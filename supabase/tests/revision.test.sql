-- Weekly revision: queueing, window, no duplicates, mastery, originals preserved, isolation.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a6', 'a@example.test'),
  ('00000000-0000-0000-0000-0000000000b6', 'b@example.test');

create temporary table t (k text primary key, v uuid);
grant all on t to authenticated, service_role;

create temporary table qs as select $$[
  {"question_text":"R1","options":{"A":"a","B":"b","C":"c","D":"d"},"correct_option":"A","explanation":"E","source_type":"user_imported","normalized_fingerprint":"r1"},
  {"question_text":"R2","options":{"A":"a","B":"b","C":"c","D":"d"},"correct_option":"A","explanation":"E","source_type":"user_imported","normalized_fingerprint":"r2"},
  {"question_text":"R3","options":{"A":"a","B":"b","C":"c","D":"d"},"correct_option":"A","explanation":"E","source_type":"user_imported","normalized_fingerprint":"r3"}
]$$::jsonb as j;
grant select on qs to service_role;

-- Two tests with the same three questions.
set local role service_role;
insert into t select 's1', public.create_test_session('00000000-0000-0000-0000-0000000000a6', 'k1', 'imported', 'SSC CGL', 'English', 'Hard', 600, (select j from qs));
insert into t select 's2', public.create_test_session('00000000-0000-0000-0000-0000000000a6', 'k2', 'imported', 'SSC CGL', 'English', 'Hard', 600, (select j from qs));

create function pg_temp.answer(sess uuid, answers text[]) returns void language plpgsql as $$
declare r record; i int := 0;
begin
  perform public.start_test(sess);
  for r in select id from public.test_session_questions where test_session_id = sess order by position loop
    i := i + 1;
    perform public.save_answers(sess, jsonb_build_array(jsonb_build_object(
      'test_session_question_id', r.id, 'selected_option', answers[i], 'marked_for_review', false)));
  end loop;
  perform public.submit_test(sess);
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a6", "role": "authenticated"}';

-- Test 1: R1 wrong, R2 right, R3 unanswered. Test 2: R1 wrong again, R2 wrong.
select pg_temp.answer((select v from t where k = 's1'), array['B', 'A', null]);
select pg_temp.answer((select v from t where k = 's2'), array['C', 'B', null]);

select results_eq(
  $$ select question_text from public.revision_eligible() order by question_text $$,
  $$ values ('R1'), ('R2') $$,
  'wrong answers are queued once per question; correct and unanswered are not');

select is((select count(*)::int from public.revision_eligible('SSC CGL', 'English')), 2, 'exam/topic filter');
select is((select count(*)::int from public.revision_eligible('SSC CHSL', null)), 0, 'filter excludes other exams');

-- Window: an item last attempted 8 local days ago is no longer eligible.
reset role;
update public.revision_queue set last_attempt_at = now() - interval '8 days'
 where question_bank_id = (select id from public.question_bank where normalized_fingerprint = 'r2');
set local role authenticated;
select results_eq($$ select question_text from public.revision_eligible() $$, $$ values ('R1') $$,
  'only wrong answers in the 7-day window are eligible');

-- 6 days ago in local time is still inside the window.
reset role;
update public.revision_queue
   set last_attempt_at = (((now() at time zone 'Asia/Kolkata')::date - 6)::timestamp + time '00:05') at time zone 'Asia/Kolkata'
 where question_bank_id = (select id from public.question_bank where normalized_fingerprint = 'r2');
set local role authenticated;
select is((select count(*)::int from public.revision_eligible()), 2, 'window starts at local midnight six days ago');

-- The same instant is outside the window for a user whose day starts later (time zone respected).
reset role;
update public.profiles set timezone = 'America/Los_Angeles' where id = '00000000-0000-0000-0000-0000000000a6';
update public.revision_queue
   set last_attempt_at = (((now() at time zone 'America/Los_Angeles')::date - 6)::timestamp - interval '1 minute') at time zone 'America/Los_Angeles'
 where question_bank_id = (select id from public.question_bank where normalized_fingerprint = 'r2');
set local role authenticated;
select is((select count(*)::int from public.revision_eligible()), 1, 'weekly window follows the user time zone');
reset role;
update public.revision_queue set last_attempt_at = now()
 where question_bank_id = (select id from public.question_bank where normalized_fingerprint = 'r2');
set local role authenticated;

-- Start revision: both questions, no duplicates, idempotent.
insert into t select 'rev', public.start_revision('rev-1');
select is(public.start_revision('rev-1'), (select v from t where k = 'rev'), 'start_revision is idempotent');
select results_eq(
  $$ select count(*)::int, count(distinct question_bank_id)::int from public.test_session_questions
     where test_session_id = (select v from t where k = 'rev') $$,
  $$ values (2, 2) $$, 'revision session has no duplicate questions');
select is((select test_type from public.test_sessions where id = (select v from t where k = 'rev')),
  'revision', 'session is a revision session');

-- Revision: R1 correct, R2 wrong.
select pg_temp.answer((select v from t where k = 'rev'), (
  select array_agg(case q.question_snapshot ->> 'question_text' when 'R1' then 'A' else 'D' end order by q.position)
  from public.test_session_questions q where q.test_session_id = (select v from t where k = 'rev')));

reset role;
select results_eq(
  $$ select qb.question_text, r.status from public.revision_queue r join public.question_bank qb on qb.id = r.question_bank_id
     where r.user_id = '00000000-0000-0000-0000-0000000000a6' order by 1 $$,
  $$ values ('R1'::text, 'mastered'::text), ('R2', 'pending') $$,
  'correct revision answer masters the question; wrong keeps it pending');
select results_eq(
  $$ select a.selected_option, a.is_correct from public.question_attempts a
     join public.test_session_questions q on q.id = a.test_session_question_id
     where q.test_session_id = (select v from t where k = 's1') and q.question_snapshot ->> 'question_text' = 'R1' $$,
  $$ values ('B'::text, false) $$, 'original wrong attempt is preserved');
set local role authenticated;
select results_eq($$ select question_text from public.revision_eligible() $$, $$ values ('R2') $$,
  'mastered questions leave the revision set');

-- Manual controls from the result page.
select lives_ok($$ select public.set_revision_status(
  (select id from public.test_session_questions where test_session_id = (select v from t where k = 's1') and position = 3), true) $$,
  'add a question to the revision list');
select is((select count(*)::int from public.revision_eligible()), 2, 'manually added question is eligible');
select lives_ok($$ select public.set_revision_status(
  (select id from public.test_session_questions where test_session_id = (select v from t where k = 's1') and position = 3), false) $$,
  'remove it again');

-- User B has nothing and cannot use A's questions.
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b6", "role": "authenticated"}';
select throws_ok($$ select public.start_revision('b-1') $$, 'P0001', 'no_eligible_questions',
  'another user''s wrong answers are never included');

select * from finish();
rollback;
