-- Core schema: cross-user isolation, hidden answer keys, no direct client writes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'b@example.test');

-- Fixtures written as the server would (privileged).
insert into public.question_bank
  (id, created_by, exam_name, topic, difficulty, question_text, options, correct_option,
   explanation, source_type, normalized_fingerprint)
values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1',
   'SSC CGL', 'English', 'Hard', 'Pick the synonym of Candid.',
   '{"A":"Frank","B":"Secretive","C":"Hostile","D":"Timid"}', 'A', 'Candid means frank.',
   'user_imported', 'fp-a1');

insert into public.test_sessions
  (id, user_id, exam_name, topic, difficulty, question_count, duration_seconds, status, test_type)
values
  ('20000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1',
   'SSC CGL', 'English', 'Hard', 1, 600, 'in_progress', 'imported'),
  ('20000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1',
   'SSC CGL', 'English', 'Hard', 1, 600, 'in_progress', 'imported');

insert into public.test_session_questions (id, test_session_id, question_bank_id, position, question_snapshot)
values
  ('30000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a1',
   '10000000-0000-0000-0000-000000000001', 1, '{"question_text":"Q"}'),
  ('30000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-0000000000b1',
   null, 1, '{"question_text":"Q"}');

insert into public.test_session_answer_keys values
  ('30000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a1', 'A', 'E'),
  ('30000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-0000000000b1', 'B', 'E');

insert into public.question_attempts (user_id, test_session_id, test_session_question_id, attempt_type)
values
  ('00000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a1',
   '30000000-0000-0000-0000-0000000000a1', 'initial'),
  ('00000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-0000000000b1',
   '30000000-0000-0000-0000-0000000000b1', 'initial');

insert into public.reference_files (user_id, storage_path, original_filename, mime_type, file_size_bytes)
values ('00000000-0000-0000-0000-0000000000b1', 'b/file.pdf', 'file.pdf', 'application/pdf', 10);

-- Database backstop for MCQ rules.
select ok(public.mcq_options_valid('{"A":"w","B":"x","C":"y","D":"z"}'), 'four distinct options are valid');
select ok(not public.mcq_options_valid('{"A":"w","B":"x","C":"y"}'), 'three options rejected');
select ok(not public.mcq_options_valid('{"A":"w","B":"x","C":"y","D":"z","E":"v"}'), 'five options rejected');
select ok(not public.mcq_options_valid('{"A":"w","B":" ","C":"y","D":"z"}'), 'empty option rejected');
select ok(not public.mcq_options_valid('{"A":"Idiosyncrasy","B":"x","C":"y","D":"  idiosyncrasy "}'),
  'duplicate options rejected (case/whitespace-insensitive)');
select ok(not public.mcq_options_valid('["w","x","y","z"]'), 'non-object options rejected');

select throws_ok(
  $$ update public.profiles set timezone = 'Mars/Olympus' where id = '00000000-0000-0000-0000-0000000000a1' $$,
  '22023', 'invalid_timezone', 'invalid time zone rejected'
);

-- As user A.
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

select results_eq($$ select id from public.test_sessions $$,
  $$ values ('20000000-0000-0000-0000-0000000000a1'::uuid) $$, 'A sees only own sessions');
select results_eq($$ select id from public.test_session_questions $$,
  $$ values ('30000000-0000-0000-0000-0000000000a1'::uuid) $$, 'A sees only own session questions');
select results_eq($$ select test_session_question_id from public.question_attempts $$,
  $$ values ('30000000-0000-0000-0000-0000000000a1'::uuid) $$, 'A sees only own attempts');
select is_empty($$ select 1 from public.reference_files $$, 'A cannot see B''s uploaded file');
select is_empty($$ select 1 from public.test_session_answer_keys $$,
  'answer keys hidden while test is in progress');
select throws_ok($$ select * from public.question_bank $$, '42501', null,
  'question bank (answer keys) not readable by clients');
select throws_ok(
  $$ update public.question_attempts set selected_option = 'A' $$, '42501', null,
  'attempts cannot be written directly');
select throws_ok(
  $$ update public.test_sessions set score = 100 $$, '42501', null, 'scores cannot be written directly');
select throws_ok(
  $$ insert into public.test_sessions (user_id, exam_name, topic, difficulty, question_count, duration_seconds, test_type)
     values ('00000000-0000-0000-0000-0000000000a1', 'x', 'x', 'Hard', 1, 600, 'imported') $$,
  '42501', null, 'sessions cannot be created directly');
select isnt_empty($$ select 1 from public.exams $$, 'exams are readable');

-- Submitted (as the server would) -> A can now read own key, still not B's.
reset role;
update public.test_sessions set status = 'submitted' where id in
  ('20000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000b1');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

select results_eq($$ select correct_option from public.test_session_answer_keys $$,
  $$ values ('A') $$, 'own answer key readable after submission, others still hidden');

set local role anon;
select throws_ok($$ select * from public.test_sessions $$, '42501', null, 'anon cannot read sessions');

select * from finish();
rollback;
