-- Phases 5-6: AI generation jobs and the credit ledger.
--
-- Credit flow (all inside single transactions, all server-only):
--   start_generation_job  -> creates the job and RESERVES cost (balance -= cost) atomically;
--                            same (user, idempotency key) returns the existing job, never a 2nd charge
--   finish_generation_job -> records CONSUME (amount 0, notes credits used) and REFUNDS the unused
--                            part (balance += reserved - used); idempotent
-- Invariant: credit_balances.balance = sum(credit_transactions.amount) per user.

-- Admin-configurable pricing and limits (single row; edit with SQL / dashboard as service role).
create table public.credit_settings (
  id boolean primary key default true check (id),
  starting_credits integer not null default 100 check (starting_credits >= 0),
  cost_per_question integer not null default 1 check (cost_per_question >= 0),
  max_jobs_per_hour integer not null default 10 check (max_jobs_per_hour > 0),
  updated_at timestamptz not null default now()
);
insert into public.credit_settings default values;

create table public.credit_balances (
  user_id uuid primary key references auth.users (id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);

create table public.generation_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  idempotency_key text not null,
  provider text,
  model text,
  input jsonb not null,
  status text not null default 'queued' check (status in ('queued', 'processing', 'completed', 'failed')),
  requested_count integer not null check (requested_count between 1 and 200),
  accepted_count integer not null default 0,
  rejected_count integer not null default 0,
  credits_reserved integer not null default 0,
  error_code text,
  usage jsonb,
  test_session_id uuid references public.test_sessions (id) on delete set null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz,
  unique (user_id, idempotency_key)
);

create index generation_jobs_user_created_idx on public.generation_jobs (user_id, created_at desc);

create table public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  generation_job_id uuid references public.generation_jobs (id) on delete set null,
  amount integer not null,
  event_type text not null check (event_type in ('grant', 'reserve', 'consume', 'refund', 'admin_adjustment')),
  idempotency_key text not null,
  description text,
  created_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);

create index credit_transactions_user_idx on public.credit_transactions (user_id, created_at desc);

-- RLS: users read their own credit data and safe job fields; nobody writes from the client.
alter table public.credit_settings enable row level security;
alter table public.credit_balances enable row level security;
alter table public.generation_jobs enable row level security;
alter table public.credit_transactions enable row level security;

revoke all on public.credit_settings, public.credit_balances, public.generation_jobs,
  public.credit_transactions from anon, authenticated;
grant select on public.credit_settings, public.credit_balances, public.credit_transactions to authenticated;
grant select (id, input, status, requested_count, accepted_count, rejected_count, credits_reserved,
              error_code, test_session_id, created_at, completed_at)
  on public.generation_jobs to authenticated;

create policy "credit_settings_read" on public.credit_settings for select to authenticated using (true);
create policy "credit_balances_select_own" on public.credit_balances
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "credit_transactions_select_own" on public.credit_transactions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "generation_jobs_select_own" on public.generation_jobs
  for select to authenticated using ((select auth.uid()) = user_id);

-- Starting credits on sign-up (once per user; idempotent via the ledger key).
create function private.grant_starting_credits(p_user_id uuid) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_amount integer := (select starting_credits from public.credit_settings);
begin
  insert into public.credit_balances (user_id, balance) values (p_user_id, 0)
  on conflict (user_id) do nothing;
  insert into public.credit_transactions (user_id, amount, event_type, idempotency_key, description)
  values (p_user_id, v_amount, 'grant', 'grant:signup', 'Starting credits')
  on conflict (user_id, idempotency_key) do nothing;
  if found then
    update public.credit_balances set balance = balance + v_amount, updated_at = now()
     where user_id = p_user_id;
  end if;
end;
$$;

create function private.on_profile_created() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.grant_starting_credits(new.id);
  return new;
end;
$$;

create trigger profiles_grant_starting_credits
  after insert on public.profiles
  for each row execute function private.on_profile_created();

-- Backfill users who signed up before credits existed.
select private.grant_starting_credits(id) from public.profiles;

-- Create a job and reserve its cost, or return the existing job for this idempotency key.
create function public.start_generation_job(
  p_user_id uuid,
  p_idempotency_key text,
  p_input jsonb,
  p_requested_count integer,
  p_provider text,
  p_model text
) returns table (job_id uuid, created boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.credit_settings;
  v_job uuid;
  v_cost integer;
begin
  select id into v_job from public.generation_jobs
   where user_id = p_user_id and idempotency_key = p_idempotency_key;
  if found then
    return query select v_job, false;
    return;
  end if;

  select * into s from public.credit_settings;
  if (select count(*) from public.generation_jobs
       where user_id = p_user_id and created_at > now() - interval '1 hour') >= s.max_jobs_per_hour then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  v_cost := s.cost_per_question * p_requested_count;

  insert into public.generation_jobs
    (user_id, idempotency_key, input, requested_count, provider, model, credits_reserved)
  values (p_user_id, p_idempotency_key, p_input, p_requested_count, p_provider, p_model, v_cost)
  on conflict (user_id, idempotency_key) do nothing
  returning id into v_job;

  if v_job is null then  -- lost a race with the same key
    select id into v_job from public.generation_jobs
     where user_id = p_user_id and idempotency_key = p_idempotency_key;
    return query select v_job, false;
    return;
  end if;

  if v_cost > 0 then
    -- Row-locked conditional decrement: concurrent reservations can't overdraw.
    update public.credit_balances set balance = balance - v_cost, updated_at = now()
     where user_id = p_user_id and balance >= v_cost;
    if not found then
      raise exception 'insufficient_credits' using errcode = 'P0001';  -- rolls back the job too
    end if;
    insert into public.credit_transactions
      (user_id, generation_job_id, amount, event_type, idempotency_key, description)
    values (p_user_id, v_job, -v_cost, 'reserve', 'reserve:' || v_job,
            format('Reserved %s credits for %s questions', v_cost, p_requested_count));
  end if;

  return query select v_job, true;
end;
$$;

-- Close a job: consume what was used, refund the rest. Safe to call more than once.
create function public.finish_generation_job(
  p_job_id uuid,
  p_status text,
  p_accepted integer default 0,
  p_rejected integer default 0,
  p_used_credits integer default 0,
  p_error_code text default null,
  p_test_session_id uuid default null,
  p_usage jsonb default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  j public.generation_jobs;
  v_used integer;
  v_refund integer;
begin
  if p_status not in ('completed', 'failed') then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  select * into j from public.generation_jobs where id = p_job_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if j.status in ('completed', 'failed') then return; end if;

  v_used := least(greatest(coalesce(p_used_credits, 0), 0), j.credits_reserved);
  if p_status = 'failed' then v_used := 0; end if;
  v_refund := j.credits_reserved - v_used;

  update public.generation_jobs set
    status = p_status,
    accepted_count = coalesce(p_accepted, 0),
    rejected_count = coalesce(p_rejected, 0),
    error_code = p_error_code,
    test_session_id = p_test_session_id,
    usage = p_usage,
    completed_at = now()
  where id = p_job_id;

  if j.credits_reserved > 0 then
    insert into public.credit_transactions
      (user_id, generation_job_id, amount, event_type, idempotency_key, description)
    values (j.user_id, j.id, 0, 'consume', 'consume:' || j.id,
            format('Used %s of %s reserved credits', v_used, j.credits_reserved))
    on conflict (user_id, idempotency_key) do nothing;

    if v_refund > 0 then
      insert into public.credit_transactions
        (user_id, generation_job_id, amount, event_type, idempotency_key, description)
      values (j.user_id, j.id, v_refund, 'refund', 'refund:' || j.id,
              case when p_status = 'failed' then 'Refund: generation failed'
                   else format('Refund: %s questions not delivered', j.requested_count - coalesce(p_accepted, 0)) end)
      on conflict (user_id, idempotency_key) do nothing;
      if found then
        update public.credit_balances set balance = balance + v_refund, updated_at = now()
         where user_id = j.user_id;
      end if;
    end if;
  end if;
end;
$$;

-- Jobs that died mid-flight (server restart, platform timeout) are failed and refunded.
create function public.fail_stale_generation_jobs(p_user_id uuid, p_older_than interval default '10 minutes')
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  n integer := 0;
begin
  for v_id in
    select id from public.generation_jobs
     where user_id = p_user_id and status in ('queued', 'processing')
       and coalesce(started_at, created_at) < now() - p_older_than
  loop
    perform public.finish_generation_job(v_id, 'failed', 0, 0, 0, 'timeout');
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Manual credit change by an operator (support, promotions). Audited in the ledger.
create function public.admin_adjust_credits(
  p_user_id uuid, p_amount integer, p_reason text, p_idempotency_key text
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance integer;
begin
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  insert into public.credit_balances (user_id) values (p_user_id) on conflict do nothing;
  insert into public.credit_transactions (user_id, amount, event_type, idempotency_key, description)
  values (p_user_id, p_amount, 'admin_adjustment', 'admin:' || p_idempotency_key, p_reason)
  on conflict (user_id, idempotency_key) do nothing;
  if found then
    update public.credit_balances set balance = balance + p_amount, updated_at = now()
     where user_id = p_user_id;
  end if;
  select balance into v_balance from public.credit_balances where user_id = p_user_id;
  return v_balance;
end;
$$;

revoke execute on function public.start_generation_job, public.finish_generation_job,
  public.fail_stale_generation_jobs, public.admin_adjust_credits from public, anon, authenticated;
grant execute on function public.start_generation_job, public.finish_generation_job,
  public.fail_stale_generation_jobs, public.admin_adjust_credits to service_role;
