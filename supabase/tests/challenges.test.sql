-- Admin role, challenges, one ranked attempt, leaderboard ordering, admin-only functions.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000ad', 'admin@example.test', '{"full_name": "Ada Admin"}'),
  ('00000000-0000-0000-0000-0000000000c1', 'c1@example.test', '{"full_name": "Riya Sharma"}'),
  ('00000000-0000-0000-0000-0000000000c2', 'c2@example.test', '{"full_name": "Arjun Mehta"}'),
  ('00000000-0000-0000-0000-0000000000c3', 'c3@example.test', '{"full_name": "Kabir"}');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000ad';
create temporary table base as select * from public.admin_overview();

create temporary table t (k text primary key, v uuid);
grant all on t to authenticated, service_role;
grant select on base to service_role;
create temporary table qs as select $$[
  {"question_text":"K1","options":{"A":"a","B":"b","C":"c","D":"d"},"correct_option":"A","explanation":"E","normalized_fingerprint":"k1"},
  {"question_text":"K2","options":{"A":"a","B":"b","C":"c","D":"d"},"correct_option":"B","explanation":"E","normalized_fingerprint":"k2"}
]$$::jsonb as j;
grant select on qs to service_role;

set local role service_role;
select throws_ok($$ select public.create_challenge('00000000-0000-0000-0000-0000000000c1', 'x', 'SSC CGL', 'Polity', 'Hard', 600, null, (select j from qs)) $$,
  '42501', 'not_admin', 'only admins can create challenges');
insert into t select 'all', public.create_challenge('00000000-0000-0000-0000-0000000000ad', 'Polity sprint', 'SSC CGL', 'Polity', 'Hard', 600, null, (select j from qs));
insert into t select 'solo', public.create_challenge('00000000-0000-0000-0000-0000000000ad', 'Just for Riya', 'SSC CGL', 'Polity', 'Hard', 600,
  '00000000-0000-0000-0000-0000000000c1', (select j from qs));

-- Helper: take a challenge as the current user with given answers and time taken.
create function pg_temp.take(cid uuid, answers text[], secs integer) returns uuid language plpgsql as $$
declare sess uuid; r record; i int := 0;
begin
  sess := public.start_challenge(cid);
  perform public.start_test(sess);
  for r in select id from public.test_session_questions where test_session_id = sess order by position loop
    i := i + 1;
    perform public.save_answers(sess, jsonb_build_array(jsonb_build_object(
      'test_session_question_id', r.id, 'selected_option', answers[i], 'marked_for_review', false)));
  end loop;
  perform public.submit_test(sess);
  return sess;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}';
select results_eq($$ select title from public.challenges where id in (select v from t) $$, $$ values ('Polity sprint') $$,
  'users see public challenges, not other users'' individual ones');
select throws_ok($$ select public.start_challenge((select v from t where k = 'solo')) $$, 'P0002', 'not_found',
  'cannot start a challenge assigned to someone else');
select throws_ok($$ update public.profiles set role = 'admin' $$, '42501', null, 'users cannot make themselves admin');
select throws_ok($$ select * from public.admin_overview() $$, '42501', null, 'admin analytics are server-only');
select throws_ok($$ select * from public.challenge_questions $$, '42501', null, 'challenge answer sources are not client-readable');

-- Arjun: 2/2. Riya: 2/2 but slower. Kabir: 1/2 fastest.
insert into t select 's2', pg_temp.take((select v from t where k = 'all'), array['A', 'B'], 0);
select is(public.start_challenge((select v from t where k = 'all')), (select v from t where k = 's2'),
  'one attempt per challenge: starting again returns the same session');

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}';
select results_eq($$ select title from public.challenges where id in (select v from t) order by title $$,
  $$ values ('Just for Riya'), ('Polity sprint') $$, 'individual challenge visible to its user');
insert into t select 's1', pg_temp.take((select v from t where k = 'all'), array['A', 'B'], 0);

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c3", "role": "authenticated"}';
insert into t select 's3', pg_temp.take((select v from t where k = 'all'), array['A', 'C'], 0);

-- Fix time taken to make ordering explicit.
reset role;
update public.test_sessions set time_taken_seconds = 300 where id = (select v from t where k = 's2');
update public.test_sessions set time_taken_seconds = 420 where id = (select v from t where k = 's1');
update public.test_sessions set time_taken_seconds = 60 where id = (select v from t where k = 's3');
set local role authenticated;

select results_eq(
  $$ select rank, name, score, time_taken_seconds, is_me from public.challenge_leaderboard((select v from t where k = 'all')) $$,
  $$ values (1::bigint, 'Arjun M.'::text, 2::numeric, 300, false),
            (2::bigint, 'Riya S.', 2::numeric, 420, false),
            (3::bigint, 'Kabir', 1::numeric, 60, true) $$,
  'ranked by marks, then faster time; names shortened; caller flagged');

select results_eq(
  $$ select rank, name, challenges, total_score from public.exam_topic_leaderboard('ssc cgl', 'polity') $$,
  $$ values (1::bigint, 'Arjun M.'::text, 1, 2::numeric), (2::bigint, 'Riya S.', 1, 2::numeric), (3::bigint, 'Kabir', 1, 1::numeric) $$,
  'exam + topic leaderboard aggregates public challenges (case-insensitive)');
select is((select count(*)::int from public.exam_topic_leaderboard('SSC CGL', 'History')), 0, 'other topics excluded');

-- Retake is practice: new session, not linked or ranked.
insert into t select 'r3', public.retake_test((select v from t where k = 's3'), 'retake-1');
reset role;
select results_eq($$ select test_type, challenge_id from public.test_sessions where id = (select v from t where k = 'r3') $$,
  $$ values ('imported'::text, null::uuid) $$, 'challenge retake is unranked practice');
select is((select count(*)::int from public.revision_queue where user_id = '00000000-0000-0000-0000-0000000000c3'), 1,
  'wrong challenge answers feed weekly revision');

set local role service_role;
select results_eq(
  $$ select o.users - b.users, o.admins - b.admins, o.tests_completed - b.tests_completed,
            o.challenges - b.challenges, o.challenge_attempts - b.challenge_attempts
     from public.admin_overview() o, base b $$,
  $$ values (0, 0, 3, 2, 3) $$, 'admin overview counts');
select results_eq($$ select display_name, tests_completed, total_score from public.admin_user_stats('arjun') $$,
  $$ values ('Arjun Mehta'::text, 1, 2::numeric) $$, 'admin per-user stats with search');

-- Admin can view any leaderboard, including individual challenges.
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000ad", "role": "authenticated"}';
select lives_ok($$ select * from public.challenge_leaderboard((select v from t where k = 'solo')) $$,
  'admin can view an individual challenge leaderboard');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}';
select throws_ok($$ select * from public.challenge_leaderboard((select v from t where k = 'solo')) $$, 'P0002', 'not_found',
  'other users cannot see an individual challenge leaderboard');

-- Deleting an admin who created challenges works and removes those challenges.
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000000ad';
select is((select count(*)::int from public.challenges where id in (select v from t)), 0,
  'admin account can be deleted; their challenges go with it');

select * from finish();
rollback;
