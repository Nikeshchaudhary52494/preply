-- Test engine: creation, start, autosave, scoring, idempotency, expiry, retake.
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a2', 'a@example.test'),
  ('00000000-0000-0000-0000-0000000000b2', 'b@example.test');

create temporary table t (k text primary key, v uuid);
grant all on t to authenticated, service_role;

-- Three valid questions; correct answers A, B, C.
create temporary table qs as select $$[
  {"question_text":"Q1","options":{"A":"a1","B":"b1","C":"c1","D":"d1"},"correct_option":"A","explanation":"E1","source_type":"user_imported","normalized_fingerprint":"fp1"},
  {"question_text":"Q2","options":{"A":"a2","B":"b2","C":"c2","D":"d2"},"correct_option":"B","explanation":"E2","source_type":"user_imported","normalized_fingerprint":"fp2"},
  {"question_text":"Q3","options":{"A":"a3","B":"b3","C":"c3","D":"d3"},"correct_option":"C","explanation":"E3","source_type":"user_imported","normalized_fingerprint":"fp3"}
]$$::jsonb as j;
grant select on qs to service_role;

-- Clients cannot create sessions with their own answer keys.
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';
select throws_ok(
  $$ select public.create_test_session('00000000-0000-0000-0000-0000000000a2', 'k', 'imported',
       'SSC CGL', 'English', 'Hard', 600, (select j from qs)) $$,
  '42501', null, 'authenticated users cannot call create_test_session');

-- Server creates the session.
set local role service_role;
insert into t select 's1', public.create_test_session('00000000-0000-0000-0000-0000000000a2', 'key-1',
  'imported', 'SSC CGL', 'English', 'Hard', 600, (select j from qs));

select is(public.create_test_session('00000000-0000-0000-0000-0000000000a2', 'key-1',
  'imported', 'SSC CGL', 'English', 'Hard', 600, (select j from qs)),
  (select v from t where k = 's1'), 'same idempotency key returns the same session');

reset role;
select is((select count(*)::int from public.test_sessions where user_id = '00000000-0000-0000-0000-0000000000a2'),
  1, 'idempotent create made one session');
select is((select count(*)::int from public.test_session_questions where test_session_id = (select v from t where k = 's1')),
  3, 'three snapshot questions');
select is((select count(*)::int from public.question_attempts where test_session_id = (select v from t where k = 's1')),
  3, 'three blank attempts');
select is((select status from public.test_sessions where id = (select v from t where k = 's1')),
  'ready', 'new session is ready, timer not started');
select is((select count(*)::int from public.question_bank where created_by = '00000000-0000-0000-0000-0000000000a2'),
  3, 'questions saved to owner bank');
select throws_ok(
  $$ select public.create_test_session('00000000-0000-0000-0000-0000000000a2', 'key-dup',
       'imported', 'SSC CGL', 'English', 'Hard', 600,
       (select jsonb_build_array(j -> 0, j -> 0) from qs)) $$,
  '23505', null, 'the same question cannot appear twice in one session');

insert into t select 'q' || position, id from public.test_session_questions
 where test_session_id = (select v from t where k = 's1');

-- User A takes the test.
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';

select throws_ok($$ select public.save_answers((select v from t where k = 's1'), '[]') $$,
  'P0001', 'not_started', 'cannot answer before starting');
select lives_ok($$ select public.start_test((select v from t where k = 's1')) $$, 'start test');
select isnt((select started_at from public.test_sessions where id = (select v from t where k = 's1')),
  null, 'server records started_at');
select is_empty($$ select 1 from public.test_session_answer_keys $$, 'answer keys hidden during the test');

select lives_ok($$ select public.save_answers((select v from t where k = 's1'), jsonb_build_array(
  jsonb_build_object('test_session_question_id', (select v from t where k = 'q1'), 'selected_option', 'A', 'marked_for_review', false),
  jsonb_build_object('test_session_question_id', (select v from t where k = 'q2'), 'selected_option', 'D', 'marked_for_review', true))) $$,
  'autosave answers');
select results_eq(
  $$ select selected_option, marked_for_review, is_correct from public.question_attempts
     where test_session_id = (select v from t where k = 's1') order by selected_option nulls last $$,
  $$ values ('A'::text, false, null::boolean), ('D', true, null), (null, false, null) $$,
  'answers saved and restorable; correctness not revealed');
select throws_ok($$ select public.save_answers((select v from t where k = 's1'), jsonb_build_array(
  jsonb_build_object('test_session_question_id', (select v from t where k = 'q3'), 'selected_option', 'E'))) $$,
  '23514', null, 'invalid option label rejected');

-- User B cannot touch A's test.
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b2", "role": "authenticated"}';
select throws_ok($$ select public.save_answers((select v from t where k = 's1'), jsonb_build_array(
  jsonb_build_object('test_session_question_id', (select v from t where k = 'q1'), 'selected_option', 'B'))) $$,
  'P0002', 'not_found', 'user B cannot update user A''s answers');
select throws_ok($$ select public.submit_test((select v from t where k = 's1')) $$,
  'P0002', 'not_found', 'user B cannot submit user A''s test');

-- A submits: 1 correct, 1 incorrect, 1 unanswered.
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';
select lives_ok($$ select public.submit_test((select v from t where k = 's1')) $$, 'submit');
select results_eq(
  $$ select status, correct_count, incorrect_count, unanswered_count, score, max_score, accuracy
     from public.test_sessions where id = (select v from t where k = 's1') $$,
  $$ values ('submitted'::text, 1, 1, 1, 1::numeric, 3::numeric, 50.00::numeric) $$,
  'server-side score: correct/incorrect/unanswered counted; accuracy = correct/answered');
select lives_ok($$ select public.submit_test((select v from t where k = 's1')) $$, 'duplicate submit is accepted');
select is((select count(*)::int from public.question_attempts where test_session_id = (select v from t where k = 's1')),
  3, 'duplicate submit does not duplicate attempts');
select throws_ok($$ select public.save_answers((select v from t where k = 's1'), jsonb_build_array(
  jsonb_build_object('test_session_question_id', (select v from t where k = 'q3'), 'selected_option', 'C'))) $$,
  'P0001', 'already_submitted', 'submitted test cannot be modified');
select is((select count(*)::int from public.test_session_answer_keys), 3, 'answer keys visible after submission');

-- Retake: same questions, fresh attempts, original untouched.
insert into t select 'r1', public.retake_test((select v from t where k = 's1'), 'retake-1');
select is((select count(*)::int from public.question_attempts
           where test_session_id = (select v from t where k = 'r1') and selected_option is null),
  3, 'retake has fresh unanswered attempts');
select is((select selected_option from public.question_attempts where test_session_question_id = (select v from t where k = 'q1')),
  'A', 'original attempt preserved after retake');

-- Timer expiry: started long ago, never submitted.
reset role;
update public.test_sessions set status = 'in_progress', started_at = now() - interval '1 hour'
 where id = (select v from t where k = 'r1');
set local role authenticated;
select throws_ok($$ select public.save_answers((select v from t where k = 'r1'), '[]') $$,
  'P0001', 'time_expired', 'answers rejected after the timer expires');
select is(public.finalize_expired_tests(), 1, 'expired test submitted automatically');
select is(public.finalize_expired_tests(), 0, 'expired test submitted only once');

select * from finish();
rollback;
