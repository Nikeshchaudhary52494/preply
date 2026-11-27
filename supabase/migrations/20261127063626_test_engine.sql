-- Phase 3: test engine. All state changes go through these functions; clients have no
-- direct write access to sessions, snapshots, keys or attempts.
--
-- Error contract (message text, read by the app): not_found, not_started, already_submitted,
-- time_expired, not_submitted, invalid_input, no_questions.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Saves are accepted this long after the deadline to absorb network latency.
create function private.save_grace() returns interval language sql immutable as $$
  select interval '15 seconds'
$$;

-- Copy questions (snapshot + answer key) into a session, with fresh unanswered attempts.
-- Order of p_source_ids defines positions 1..n.
create function private.copy_questions(
  p_to uuid, p_user_id uuid, p_source_ids uuid[], p_attempt_type text
) returns integer
language plpgsql
set search_path = ''
as $$
declare
  r record;
  v_pos integer := 0;
  v_sqid uuid;
begin
  for r in
    select q.question_bank_id, q.question_snapshot, k.correct_option, k.explanation
    from unnest(p_source_ids) with ordinality as src(id, ord)
    join public.test_session_questions q on q.id = src.id
    join public.test_session_answer_keys k on k.test_session_question_id = q.id
    order by src.ord
  loop
    v_pos := v_pos + 1;
    insert into public.test_session_questions (test_session_id, question_bank_id, position, question_snapshot)
    values (p_to, r.question_bank_id, v_pos, r.question_snapshot)
    returning id into v_sqid;
    insert into public.test_session_answer_keys values (v_sqid, p_to, r.correct_option, r.explanation);
    insert into public.question_attempts (user_id, test_session_id, test_session_question_id, attempt_type)
    values (p_user_id, p_to, v_sqid, p_attempt_type);
  end loop;
  return v_pos;
end;
$$;

-- Score a locked, in-progress session. Caller must have verified ownership.
create function private.score_session(s public.test_sessions) returns void
language plpgsql
set search_path = ''
as $$
declare
  c integer;
  i integer;
  u integer;
  pts_correct numeric := coalesce((s.scoring ->> 'correct')::numeric, 1);
  pts_incorrect numeric := coalesce((s.scoring ->> 'incorrect')::numeric, 0);
  pts_unanswered numeric := coalesce((s.scoring ->> 'unanswered')::numeric, 0);
begin
  update public.question_attempts a
     set is_correct = (a.selected_option = k.correct_option)
    from public.test_session_answer_keys k
   where a.test_session_id = s.id
     and k.test_session_question_id = a.test_session_question_id;

  select count(*) filter (where is_correct),
         count(*) filter (where is_correct is false),
         count(*) filter (where selected_option is null)
    into c, i, u
    from public.question_attempts
   where test_session_id = s.id;

  update public.test_sessions set
    status = 'submitted',
    -- A late (lazy) submission is dated at the deadline, not when the user came back.
    submitted_at = least(now(), s.started_at + make_interval(secs => s.duration_seconds)),
    correct_count = c,
    incorrect_count = i,
    unanswered_count = u,
    score = c * pts_correct + i * pts_incorrect + u * pts_unanswered,
    max_score = s.question_count * pts_correct,
    accuracy = case when c + i > 0 then round(c * 100.0 / (c + i), 2) end,
    time_taken_seconds = least(extract(epoch from now() - s.started_at)::integer, s.duration_seconds)
  where id = s.id;
end;
$$;

-- Server-only: create a ready-to-start session from validated questions (import or AI).
-- Idempotent per (user, idempotency key). Questions are upserted into the owner's bank by
-- fingerprint; the session stores an immutable snapshot.
create function public.create_test_session(
  p_user_id uuid,
  p_idempotency_key text,
  p_test_type text,
  p_exam_name text,
  p_topic text,
  p_difficulty text,
  p_duration_seconds integer,
  p_questions jsonb,
  p_source_file_id uuid default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session uuid;
  v_q jsonb;
  v_pos integer := 0;
  v_qid uuid;
  v_sqid uuid;
begin
  if jsonb_typeof(p_questions) is distinct from 'array' or jsonb_array_length(p_questions) = 0 then
    raise exception 'no_questions' using errcode = '22023';
  end if;

  insert into public.test_sessions
    (user_id, exam_name, topic, difficulty, question_count, duration_seconds, test_type, idempotency_key)
  values
    (p_user_id, p_exam_name, p_topic, p_difficulty, jsonb_array_length(p_questions),
     p_duration_seconds, p_test_type, p_idempotency_key)
  on conflict (user_id, idempotency_key) do nothing
  returning id into v_session;

  if v_session is null then
    select id into v_session from public.test_sessions
     where user_id = p_user_id and idempotency_key = p_idempotency_key;
    return v_session;
  end if;

  for v_q in select value from jsonb_array_elements(p_questions) loop
    v_pos := v_pos + 1;

    insert into public.question_bank
      (created_by, exam_name, topic, difficulty, question_text, question_type, options,
       correct_option, explanation, topic_tag, language, source_type, source_file_id, source_ref,
       normalized_fingerprint)
    values
      (p_user_id, p_exam_name, p_topic, p_difficulty, v_q ->> 'question_text',
       coalesce(v_q ->> 'question_type', 'other'), v_q -> 'options', v_q ->> 'correct_option',
       v_q ->> 'explanation', v_q ->> 'topic_tag', coalesce(v_q ->> 'language', 'English'),
       v_q ->> 'source_type', p_source_file_id, v_q ->> 'source_ref', v_q ->> 'normalized_fingerprint')
    on conflict (created_by, normalized_fingerprint) do update set
      question_text = excluded.question_text,
      question_type = excluded.question_type,
      options = excluded.options,
      correct_option = excluded.correct_option,
      explanation = excluded.explanation,
      topic_tag = excluded.topic_tag
    returning id into v_qid;

    insert into public.test_session_questions (test_session_id, question_bank_id, position, question_snapshot)
    values (v_session, v_qid, v_pos, jsonb_build_object(
      'question_text', v_q ->> 'question_text',
      'options', v_q -> 'options',
      'question_type', coalesce(v_q ->> 'question_type', 'other'),
      'topic_tag', v_q ->> 'topic_tag',
      'source_type', v_q ->> 'source_type',
      'source_ref', v_q ->> 'source_ref'))
    returning id into v_sqid;

    insert into public.test_session_answer_keys
    values (v_sqid, v_session, v_q ->> 'correct_option', v_q ->> 'explanation');

    insert into public.question_attempts (user_id, test_session_id, test_session_question_id, attempt_type)
    values (p_user_id, v_session, v_sqid, 'initial');
  end loop;

  return v_session;
end;
$$;

-- Start the timer (server clock). Idempotent: starting a started test is a no-op.
create function public.start_test(p_session_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.test_sessions
     set status = 'in_progress', started_at = now()
   where id = p_session_id and user_id = (select auth.uid()) and status = 'ready';
  if not found and not exists (
    select 1 from public.test_sessions where id = p_session_id and user_id = (select auth.uid())
  ) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
end;
$$;

-- Autosave: p_answers = [{test_session_question_id, selected_option|null, marked_for_review}].
create function public.save_answers(p_session_id uuid, p_answers jsonb) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.test_sessions;
begin
  if jsonb_typeof(p_answers) is distinct from 'array' or jsonb_array_length(p_answers) > 200 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;

  -- FOR SHARE serializes against submit_test's FOR UPDATE: a save racing a submit either
  -- lands before scoring or is rejected after it, never in between.
  select * into s from public.test_sessions
   where id = p_session_id and user_id = (select auth.uid())
   for share;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if s.status = 'submitted' then raise exception 'already_submitted' using errcode = 'P0001'; end if;
  if s.status <> 'in_progress' then raise exception 'not_started' using errcode = 'P0001'; end if;
  if now() > s.started_at + make_interval(secs => s.duration_seconds) + private.save_grace() then
    raise exception 'time_expired' using errcode = 'P0001';
  end if;

  update public.question_attempts a set
    selected_option = x.selected_option,
    marked_for_review = coalesce(x.marked_for_review, a.marked_for_review),
    answered_at = case when x.selected_option is distinct from a.selected_option
                       then now() else a.answered_at end
  from jsonb_to_recordset(p_answers)
       as x(test_session_question_id uuid, selected_option text, marked_for_review boolean)
  where a.test_session_id = p_session_id
    and a.test_session_question_id = x.test_session_question_id;
end;
$$;

-- Submit and score on the server. Idempotent: a second submit returns without changes.
create function public.submit_test(p_session_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.test_sessions;
begin
  select * into s from public.test_sessions
   where id = p_session_id and user_id = (select auth.uid())
   for update;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if s.status = 'submitted' then return; end if;
  if s.status <> 'in_progress' then raise exception 'not_started' using errcode = 'P0001'; end if;
  perform private.score_session(s);
end;
$$;

-- Submit any of the caller's tests whose time ran out while they were away.
create function public.finalize_expired_tests() returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.test_sessions;
  n integer := 0;
begin
  for s in
    select * from public.test_sessions
     where user_id = (select auth.uid()) and status = 'in_progress'
       and now() > started_at + make_interval(secs => duration_seconds) + private.save_grace()
     for update skip locked
  loop
    perform private.score_session(s);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- New session with the same questions (no generation, no credits). Idempotent per key.
create function public.retake_test(p_session_id uuid, p_idempotency_key text) returns uuid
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
     src.duration_seconds, src.test_type, src.scoring, p_idempotency_key, src.id)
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

revoke execute on function public.create_test_session from public, anon, authenticated;
grant execute on function public.create_test_session to service_role;

revoke execute on function public.start_test, public.save_answers, public.submit_test,
  public.finalize_expired_tests, public.retake_test from public, anon;
grant execute on function public.start_test, public.save_answers, public.submit_test,
  public.finalize_expired_tests, public.retake_test to authenticated;
