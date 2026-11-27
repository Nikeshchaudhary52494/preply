-- Phase 8: weekly wrong-answer revision.
--
-- Rules:
--   * A wrong answer in a normal test puts the question in the user's queue (pending).
--   * Eligible for weekly revision = pending AND last attempted within the last 7 local days
--     (today and the 6 days before, in the profile time zone).
--   * A correct answer in a revision attempt marks it mastered; a wrong one keeps it pending
--     and refreshes last_attempt_at (so it stays in the window).
--   * Revision sessions copy the original snapshot; original attempts are never modified.
--   * One queue row per (user, question): a session can never contain a question twice.

create table public.revision_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  question_bank_id uuid not null references public.question_bank (id) on delete cascade,
  source_test_session_question_id uuid not null references public.test_session_questions (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'mastered', 'archived')),
  last_attempt_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, question_bank_id)
);

create index revision_queue_eligible_idx on public.revision_queue (user_id, status, last_attempt_at desc);

alter table public.revision_queue enable row level security;
revoke all on public.revision_queue from anon, authenticated;
grant select on public.revision_queue to authenticated;
create policy "revision_queue_select_own" on public.revision_queue
  for select to authenticated using ((select auth.uid()) = user_id);

-- Maintain the queue when attempts are scored (scoring sets is_correct).
create function private.sync_revision_queue() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_qb uuid;
  v_at timestamptz;
begin
  if new.is_correct is null or new.is_correct is not distinct from old.is_correct then
    return new;
  end if;
  select q.question_bank_id, least(now(), s.started_at + make_interval(secs => s.duration_seconds))
    into v_qb, v_at
    from public.test_session_questions q
    join public.test_sessions s on s.id = q.test_session_id
   where q.id = new.test_session_question_id;
  if v_qb is null then return new; end if;

  if new.attempt_type = 'initial' then
    if not new.is_correct then
      insert into public.revision_queue (user_id, question_bank_id, source_test_session_question_id, status, last_attempt_at)
      values (new.user_id, v_qb, new.test_session_question_id, 'pending', v_at)
      on conflict (user_id, question_bank_id) do update set
        status = 'pending',
        last_attempt_at = excluded.last_attempt_at,
        source_test_session_question_id = excluded.source_test_session_question_id;
    end if;
  else
    update public.revision_queue
       set status = case when new.is_correct then 'mastered' else 'pending' end,
           last_attempt_at = v_at
     where user_id = new.user_id and question_bank_id = v_qb and status <> 'archived';
  end if;
  return new;
end;
$$;

create trigger question_attempts_sync_revision
  after update of is_correct on public.question_attempts
  for each row execute function private.sync_revision_queue();

-- Eligible questions for the caller, optionally filtered by exam/topic.
create function public.revision_eligible(p_exam text default null, p_topic text default null)
returns table (
  queue_id uuid, question_bank_id uuid, source_test_session_question_id uuid,
  exam_name text, topic text, question_text text, last_attempt_at timestamptz
)
language sql
stable
set search_path = ''
as $$
  with tz as (select public.my_timezone() as name)
  select r.id, r.question_bank_id, r.source_test_session_question_id, s.exam_name, s.topic,
         q.question_snapshot ->> 'question_text', r.last_attempt_at
  from public.revision_queue r
  join public.test_session_questions q on q.id = r.source_test_session_question_id
  join public.test_sessions s on s.id = q.test_session_id
  cross join tz
  where r.user_id = (select auth.uid())
    and r.status = 'pending'
    and r.last_attempt_at >= (((now() at time zone tz.name)::date - 6)::timestamp at time zone tz.name)
    and (p_exam is null or s.exam_name = p_exam)
    and (p_topic is null or s.topic = p_topic)
  order by r.last_attempt_at desc
$$;

-- Build a revision session from eligible questions (no credits, no generation).
create function public.start_revision(
  p_idempotency_key text,
  p_exam text default null,
  p_topic text default null,
  p_limit integer default 50
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ids uuid[];
  v_new uuid;
  v_n integer;
begin
  select id into v_new from public.test_sessions where user_id = v_uid and idempotency_key = p_idempotency_key;
  if found then return v_new; end if;

  select array_agg(e.source_test_session_question_id) into v_ids
    from (select source_test_session_question_id
            from public.revision_eligible(p_exam, p_topic)
           limit least(greatest(p_limit, 1), 100)) e;
  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n = 0 then raise exception 'no_eligible_questions' using errcode = 'P0001'; end if;

  insert into public.test_sessions
    (user_id, exam_name, topic, difficulty, question_count, duration_seconds, test_type, idempotency_key)
  values
    (v_uid, coalesce(p_exam, 'Mixed exams'), coalesce(p_topic, 'Weekly revision'), 'Mixed', v_n,
     greatest(60, v_n * 60), 'revision', p_idempotency_key)
  on conflict (user_id, idempotency_key) do nothing
  returning id into v_new;
  if v_new is null then
    select id into v_new from public.test_sessions where user_id = v_uid and idempotency_key = p_idempotency_key;
    return v_new;
  end if;

  perform private.copy_questions(v_new, v_uid, v_ids, 'revision');
  return v_new;
end;
$$;

-- Result page controls: add a reviewed question to the revision list, or remove it.
create function public.set_revision_status(p_test_session_question_id uuid, p_add boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_qb uuid;
begin
  select q.question_bank_id into v_qb
    from public.test_session_questions q
    join public.test_sessions s on s.id = q.test_session_id
   where q.id = p_test_session_question_id and s.user_id = v_uid and s.status = 'submitted';
  if v_qb is null then raise exception 'not_found' using errcode = 'P0002'; end if;

  if p_add then
    insert into public.revision_queue (user_id, question_bank_id, source_test_session_question_id, status, last_attempt_at)
    values (v_uid, v_qb, p_test_session_question_id, 'pending', now())
    on conflict (user_id, question_bank_id) do update set status = 'pending', last_attempt_at = now();
  else
    update public.revision_queue set status = 'archived'
     where user_id = v_uid and question_bank_id = v_qb;
  end if;
end;
$$;

revoke execute on function public.revision_eligible, public.start_revision, public.set_revision_status
  from public, anon;
grant execute on function public.revision_eligible, public.start_revision, public.set_revision_status
  to authenticated;
