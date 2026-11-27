-- Admin role, admin-published challenges (for everyone or one user), leaderboards, admin stats.
--
-- Rules:
--   * Role lives in profiles.role; users can't change it (column grants allow only timezone).
--   * A challenge is a fixed question set published by an admin, to everyone or to one user.
--   * One ranked attempt per user per challenge (unique index); retakes are plain practice.
--   * Ranking: score desc, then time taken asc (faster wins on equal marks), then earlier finish.

alter table public.profiles
  add column role text not null default 'user' check (role in ('user', 'admin'));

create function private.is_admin(p_user_id uuid) returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select role = 'admin' from public.profiles where id = p_user_id), false)
$$;

-- Leaderboard display name: first name + last initial (no emails shown to other users).
create function private.public_name(p_display_name text) returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_display_name is null or btrim(p_display_name) = '' then 'Anonymous'
    when strpos(btrim(p_display_name), ' ') = 0 then btrim(p_display_name)
    else split_part(btrim(p_display_name), ' ', 1) || ' '
         || left(reverse(split_part(reverse(btrim(p_display_name)), ' ', 1)), 1) || '.'
  end
$$;

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  -- Deleting an admin removes their challenges; attempts keep their own question snapshots.
  created_by uuid references auth.users (id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 120),
  exam_name text not null check (length(btrim(exam_name)) between 1 and 100),
  topic text not null check (length(btrim(topic)) between 1 and 100),
  difficulty text not null check (difficulty in ('Moderate', 'Hard', 'Very Hard', 'Extremely Hard')),
  duration_seconds integer not null check (duration_seconds between 60 and 21600),
  question_count integer not null check (question_count between 1 and 200),
  -- null = everyone; otherwise only this user can see and take it.
  target_user_id uuid references auth.users (id) on delete cascade,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create index challenges_exam_topic_idx on public.challenges (lower(exam_name), lower(topic));

create table public.challenge_questions (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  position integer not null check (position >= 1),
  question_bank_id uuid not null references public.question_bank (id) on delete cascade,
  primary key (challenge_id, position),
  unique (challenge_id, question_bank_id)
);

alter table public.challenges enable row level security;
alter table public.challenge_questions enable row level security;
revoke all on public.challenges, public.challenge_questions from anon, authenticated;
grant select on public.challenges to authenticated;
create policy "challenges_visible" on public.challenges
  for select to authenticated
  using (is_published and (target_user_id is null or target_user_id = (select auth.uid())));
-- challenge_questions: no client access (start_challenge copies them server-side).

alter table public.test_sessions
  add column challenge_id uuid references public.challenges (id) on delete set null;
alter table public.test_sessions drop constraint test_sessions_test_type_check;
alter table public.test_sessions add constraint test_sessions_test_type_check
  check (test_type in ('generated', 'revision', 'imported', 'challenge'));
create unique index test_sessions_one_attempt_per_challenge
  on public.test_sessions (user_id, challenge_id) where challenge_id is not null;
create index test_sessions_challenge_idx on public.test_sessions (challenge_id) where status = 'submitted';

-- Server-only (after an admin check): publish validated questions as a challenge.
create function public.create_challenge(
  p_admin_id uuid,
  p_title text,
  p_exam_name text,
  p_topic text,
  p_difficulty text,
  p_duration_seconds integer,
  p_target_user_id uuid,
  p_questions jsonb
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_q jsonb;
  v_pos integer := 0;
  v_qid uuid;
begin
  if not private.is_admin(p_admin_id) then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if jsonb_typeof(p_questions) is distinct from 'array' or jsonb_array_length(p_questions) = 0 then
    raise exception 'no_questions' using errcode = '22023';
  end if;

  insert into public.challenges
    (created_by, title, exam_name, topic, difficulty, duration_seconds, question_count, target_user_id)
  values
    (p_admin_id, p_title, p_exam_name, p_topic, p_difficulty, p_duration_seconds,
     jsonb_array_length(p_questions), p_target_user_id)
  returning id into v_id;

  for v_q in select value from jsonb_array_elements(p_questions) loop
    v_pos := v_pos + 1;
    insert into public.question_bank
      (created_by, exam_name, topic, difficulty, question_text, question_type, options,
       correct_option, explanation, topic_tag, language, source_type, normalized_fingerprint, visibility)
    values
      (p_admin_id, p_exam_name, p_topic, p_difficulty, v_q ->> 'question_text',
       coalesce(v_q ->> 'question_type', 'other'), v_q -> 'options', v_q ->> 'correct_option',
       v_q ->> 'explanation', v_q ->> 'topic_tag', 'English', 'admin_created',
       v_q ->> 'normalized_fingerprint', 'shared')
    on conflict (created_by, normalized_fingerprint) do update set
      question_text = excluded.question_text,
      options = excluded.options,
      correct_option = excluded.correct_option,
      explanation = excluded.explanation,
      visibility = 'shared'
    returning id into v_qid;
    insert into public.challenge_questions (challenge_id, position, question_bank_id)
    values (v_id, v_pos, v_qid);
  end loop;
  return v_id;
end;
$$;

-- Start (or resume) the caller's single ranked attempt at a challenge.
create function public.start_challenge(p_challenge_id uuid) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  c public.challenges;
  v_session uuid;
  r record;
  v_sqid uuid;
begin
  select * into c from public.challenges
   where id = p_challenge_id and is_published
     and (target_user_id is null or target_user_id = v_uid);
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;

  insert into public.test_sessions
    (user_id, exam_name, topic, difficulty, question_count, duration_seconds, test_type, challenge_id)
  values
    (v_uid, c.exam_name, c.topic, c.difficulty, c.question_count, c.duration_seconds, 'challenge', c.id)
  on conflict (user_id, challenge_id) where challenge_id is not null do nothing
  returning id into v_session;

  if v_session is null then  -- already attempted: return that session
    select id into v_session from public.test_sessions where user_id = v_uid and challenge_id = c.id;
    return v_session;
  end if;

  for r in
    select cq.position, q.id as qid, q.question_text, q.options, q.question_type, q.topic_tag,
           q.correct_option, q.explanation
    from public.challenge_questions cq
    join public.question_bank q on q.id = cq.question_bank_id
    where cq.challenge_id = c.id
    order by cq.position
  loop
    insert into public.test_session_questions (test_session_id, question_bank_id, position, question_snapshot)
    values (v_session, r.qid, r.position, jsonb_build_object(
      'question_text', r.question_text, 'options', r.options, 'question_type', r.question_type,
      'topic_tag', r.topic_tag, 'source_type', 'admin_created', 'source_ref', null))
    returning id into v_sqid;
    insert into public.test_session_answer_keys values (v_sqid, v_session, r.correct_option, r.explanation);
    insert into public.question_attempts (user_id, test_session_id, test_session_question_id, attempt_type)
    values (v_uid, v_session, v_sqid, 'initial');
  end loop;
  return v_session;
end;
$$;

-- Ranked results for one challenge (visible to anyone who can see it, and to admins).
create function public.challenge_leaderboard(p_challenge_id uuid)
returns table (
  rank bigint, name text, score numeric, max_score numeric, accuracy numeric,
  time_taken_seconds integer, submitted_at timestamptz, is_me boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if not exists (
    select 1 from public.challenges c
     where c.id = p_challenge_id
       and (private.is_admin(v_uid)
            or (c.is_published and (c.target_user_id is null or c.target_user_id = v_uid)))
  ) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  return query
  select rank() over (order by s.score desc, s.time_taken_seconds asc),
         private.public_name(p.display_name),
         s.score, s.max_score, s.accuracy, s.time_taken_seconds, s.submitted_at,
         s.user_id = v_uid
  from public.test_sessions s
  join public.profiles p on p.id = s.user_id
  where s.challenge_id = p_challenge_id and s.status = 'submitted'
  order by s.score desc, s.time_taken_seconds asc, s.submitted_at asc
  limit 200;
end;
$$;

-- Combined ranking over all public challenges of an exam (and optionally one topic).
create function public.exam_topic_leaderboard(p_exam text, p_topic text default null)
returns table (
  rank bigint, name text, challenges integer, total_score numeric, total_max numeric,
  total_time_seconds integer, is_me boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with scores as (
    select s.user_id, count(*)::integer as challenges, sum(s.score) as total_score,
           sum(s.max_score) as total_max, sum(s.time_taken_seconds)::integer as total_time
    from public.test_sessions s
    join public.challenges c on c.id = s.challenge_id
    where s.status = 'submitted' and c.is_published and c.target_user_id is null
      and lower(c.exam_name) = lower(p_exam)
      and (p_topic is null or lower(c.topic) = lower(p_topic))
    group by s.user_id
  )
  select rank() over (order by sc.total_score desc, sc.total_time asc),
         private.public_name(p.display_name), sc.challenges, sc.total_score, sc.total_max,
         sc.total_time, sc.user_id = (select auth.uid())
  from scores sc
  join public.profiles p on p.id = sc.user_id
  order by sc.total_score desc, sc.total_time asc
  limit 200
$$;

-- Admin analytics (service role only; the server checks the admin role first).
create function public.admin_overview()
returns table (
  users integer, admins integer, active_7d integer, tests_completed integer,
  questions_answered integer, accuracy numeric, challenges integer, challenge_attempts integer
)
language sql
stable
set search_path = ''
as $$
  select
    (select count(*)::integer from public.profiles),
    (select count(*)::integer from public.profiles where role = 'admin'),
    (select count(distinct user_id)::integer from public.test_sessions
      where status = 'submitted' and submitted_at > now() - interval '7 days'),
    (select count(*)::integer from public.test_sessions where status = 'submitted'),
    (select coalesce(sum(correct_count + incorrect_count), 0)::integer from public.test_sessions where status = 'submitted'),
    (select case when sum(correct_count + incorrect_count) > 0
                 then round(sum(correct_count) * 100.0 / sum(correct_count + incorrect_count), 2) end
       from public.test_sessions where status = 'submitted'),
    (select count(*)::integer from public.challenges),
    (select count(*)::integer from public.test_sessions where challenge_id is not null and status = 'submitted')
$$;

create function public.admin_user_stats(p_search text default null, p_limit integer default 100)
returns table (
  id uuid, display_name text, email text, role text, joined_at timestamptz,
  tests_completed integer, total_score numeric, accuracy numeric, last_active timestamptz, credits integer
)
language sql
stable
set search_path = ''
as $$
  select p.id, p.display_name, p.email, p.role, p.created_at,
         count(s.id) filter (where s.status = 'submitted')::integer,
         coalesce(sum(s.score) filter (where s.status = 'submitted'), 0),
         case when sum(s.correct_count + s.incorrect_count) filter (where s.status = 'submitted') > 0
              then round(sum(s.correct_count) filter (where s.status = 'submitted') * 100.0
                         / sum(s.correct_count + s.incorrect_count) filter (where s.status = 'submitted'), 2) end,
         max(s.submitted_at),
         (select balance from public.credit_balances b where b.user_id = p.id)
  from public.profiles p
  left join public.test_sessions s on s.user_id = p.id
  where p_search is null or p.email ilike '%' || p_search || '%' or p.display_name ilike '%' || p_search || '%'
  group by p.id
  order by max(s.submitted_at) desc nulls last, p.created_at desc
  limit least(greatest(p_limit, 1), 500)
$$;

-- A retake of a challenge is plain practice: not linked to the challenge, never ranked.
create or replace function public.retake_test(p_session_id uuid, p_idempotency_key text) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  src public.test_sessions;
  v_new uuid;
begin
  select * into src from public.test_sessions
   where id = p_session_id and user_id = (select auth.uid());
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if src.status <> 'submitted' then raise exception 'not_submitted' using errcode = 'P0001'; end if;

  insert into public.test_sessions
    (user_id, exam_name, topic, difficulty, question_count, duration_seconds, test_type, scoring,
     idempotency_key, source_test_session_id)
  values
    (src.user_id, src.exam_name, src.topic, src.difficulty, src.question_count,
     src.duration_seconds, case when src.test_type = 'challenge' then 'imported' else src.test_type end,
     src.scoring, p_idempotency_key, src.id)
  on conflict (user_id, idempotency_key) do nothing
  returning id into v_new;

  if v_new is null then
    select id into v_new from public.test_sessions
     where user_id = src.user_id and idempotency_key = p_idempotency_key;
    return v_new;
  end if;

  perform private.copy_questions(
    v_new, src.user_id,
    array(select id from public.test_session_questions where test_session_id = src.id order by position),
    case when src.test_type = 'revision' then 'revision' else 'initial' end);
  return v_new;
end;
$$;

revoke execute on function public.create_challenge, public.admin_overview, public.admin_user_stats
  from public, anon, authenticated;
grant execute on function public.create_challenge, public.admin_overview, public.admin_user_stats
  to service_role;
revoke execute on function public.start_challenge, public.challenge_leaderboard,
  public.exam_topic_leaderboard from public, anon;
grant execute on function public.start_challenge, public.challenge_leaderboard,
  public.exam_topic_leaderboard to authenticated;
