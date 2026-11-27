-- Analytics: daily averages, time zones, drafts excluded, per-user isolation.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a3', 'a@example.test'),
  ('00000000-0000-0000-0000-0000000000b3', 'b@example.test');
-- profiles default to Asia/Kolkata (UTC+5:30)

create temporary table d as
  select (now() at time zone 'Asia/Kolkata')::date as today;
grant select on d to authenticated;

-- Local-time helper: day offset + local clock time in IST -> timestamptz.
create function pg_temp.ist(days integer, t time) returns timestamptz language sql as $$
  select ((select today from d) + days + t) at time zone 'Asia/Kolkata'
$$;

insert into public.test_sessions
  (user_id, exam_name, topic, difficulty, question_count, duration_seconds, status, test_type,
   started_at, submitted_at, correct_count, incorrect_count, unanswered_count, accuracy, score, max_score)
values
  -- two tests on the same local day: accuracy 50 and 100 -> daily average 75
  ('00000000-0000-0000-0000-0000000000a3', 'SSC CGL', 'English', 'Hard', 2, 600, 'submitted', 'imported',
   pg_temp.ist(-2, '09:50'), pg_temp.ist(-2, '10:00'), 1, 1, 0, 50, 1, 2),
  ('00000000-0000-0000-0000-0000000000a3', 'SSC CGL', 'English', 'Hard', 2, 600, 'submitted', 'imported',
   pg_temp.ist(-2, '10:50'), pg_temp.ist(-2, '11:00'), 2, 0, 0, 100, 2, 2),
  -- 00:30 IST = previous day in UTC: must land on day -1 for an IST user
  ('00000000-0000-0000-0000-0000000000a3', 'SSC CGL', 'english', 'Hard', 1, 600, 'submitted', 'imported',
   pg_temp.ist(-1, '00:20'), pg_temp.ist(-1, '00:30'), 0, 1, 0, 0, 0, 1),
  -- nothing answered: counts as a completed test, excluded from the accuracy mean
  ('00000000-0000-0000-0000-0000000000a3', 'SSC CGL', 'History', 'Hard', 2, 600, 'submitted', 'imported',
   pg_temp.ist(-1, '08:50'), pg_temp.ist(-1, '09:00'), 0, 0, 2, null, 0, 2),
  -- generated but never started: not activity
  ('00000000-0000-0000-0000-0000000000a3', 'SSC CGL', 'English', 'Hard', 5, 600, 'ready', 'generated',
   null, null, null, null, null, null, null, null),
  -- another user's test
  ('00000000-0000-0000-0000-0000000000b3', 'SSC CGL', 'English', 'Hard', 2, 600, 'submitted', 'imported',
   pg_temp.ist(-2, '09:50'), pg_temp.ist(-2, '10:00'), 2, 0, 0, 100, 2, 2);

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a3", "role": "authenticated"}';

select results_eq(
  $$ select bucket, tests, avg_accuracy, correct, incorrect, unanswered from public.analytics_series(30, 'day') $$,
  $$ values ((select today from d) - 2, 2, 75.00::numeric, 3, 1, 0),
            ((select today from d) - 1, 2, 0.00::numeric, 0, 1, 2) $$,
  'daily average accuracy across same-day tests; local-day bucketing; drafts and other users excluded');

select results_eq(
  $$ select day, tests from public.activity_days() $$,
  $$ values ((select today from d) - 2, 2), ((select today from d) - 1, 2) $$,
  'heatmap counts completed tests per local day, not drafts');

select results_eq(
  $$ select tests_completed, questions_presented, questions_answered, correct, incorrect, accuracy, tests_today
     from public.analytics_overview() $$,
  $$ values (4, 7, 5, 3, 2, 60.00::numeric, 0) $$,
  'overview: accuracy = correct / answered across all tests');

select results_eq(
  $$ select topic, tests, accuracy from public.analytics_topics(30) where lower(topic) = 'english' $$,
  $$ values ('English'::text, 3, 60.00::numeric) $$,
  'topic performance groups case-insensitively');

select is((select tests from public.analytics_series(30, 'week') where bucket = date_trunc('week', (select today from d) - 1)::date),
  case when date_trunc('week', (select today from d) - 1) = date_trunc('week', (select today from d) - 2) then 4 else 2 end,
  'weekly buckets sum daily tests');

select is((select count(*)::int from public.analytics_series(1, 'day')), 0,
  'window of 1 day (today only) excludes older tests');

select is(public.local_today(), (select today from d), 'local today follows profile time zone');

-- Same data viewed by a UTC user: the 00:30 IST test moves to the previous day.
reset role;
update public.profiles set timezone = 'UTC' where id = '00000000-0000-0000-0000-0000000000a3';
set local role authenticated;

select is(
  (select tests from public.activity_days() where day = (pg_temp.ist(-1, '00:30') at time zone 'UTC')::date),
  3, 'user time zone respected: day boundaries move with the profile zone');

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b3", "role": "authenticated"}';
select is((select sum(tests)::int from public.activity_days()), 1, 'user B sees only their own activity');

select * from finish();
rollback;
