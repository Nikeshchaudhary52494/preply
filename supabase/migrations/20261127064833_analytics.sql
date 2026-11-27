-- Phase 4: analytics, aggregated in the database in the user's time zone.
-- Definitions (shown as labels in the UI):
--   tests completed     = submitted sessions (generated-but-never-started tests never count)
--   accuracy            = correct / answered * 100; NULL (shown as N/A) when nothing answered
--   daily avg accuracy  = mean of per-test accuracy for tests submitted that local day
--                         (tests with no answered questions are excluded from the mean)
--   activity day        = local calendar date of submitted_at in profiles.timezone
-- All functions run as the caller (RLS applies) and also filter by auth.uid().

create function public.my_timezone() returns text
language sql
stable
set search_path = ''
as $$
  select coalesce((select timezone from public.profiles where id = (select auth.uid())), 'UTC')
$$;

create function public.analytics_overview()
returns table (
  tests_completed integer,
  questions_presented integer,
  questions_answered integer,
  correct integer,
  incorrect integer,
  accuracy numeric,
  tests_today integer
)
language sql
stable
set search_path = ''
as $$
  with tz as (select public.my_timezone() as name)
  select
    count(*)::integer,
    coalesce(sum(s.question_count), 0)::integer,
    coalesce(sum(s.correct_count + s.incorrect_count), 0)::integer,
    coalesce(sum(s.correct_count), 0)::integer,
    coalesce(sum(s.incorrect_count), 0)::integer,
    case when sum(s.correct_count + s.incorrect_count) > 0
         then round(sum(s.correct_count) * 100.0 / sum(s.correct_count + s.incorrect_count), 2) end,
    (count(*) filter (where (s.submitted_at at time zone tz.name)::date
                            = (now() at time zone tz.name)::date))::integer
  from public.test_sessions s, tz
  where s.user_id = (select auth.uid()) and s.status = 'submitted'
$$;

-- Buckets of the last p_days local days (including today), by 'day' or ISO 'week'.
create function public.analytics_series(p_days integer, p_bucket text default 'day')
returns table (
  bucket date,
  tests integer,
  avg_accuracy numeric,
  correct integer,
  incorrect integer,
  unanswered integer
)
language sql
stable
set search_path = ''
as $$
  with tz as (select public.my_timezone() as name),
  bounds as (
    -- Local midnight p_days-1 days ago, as an absolute instant (index-friendly, DST-safe).
    select (((now() at time zone tz.name)::date - (least(greatest(p_days, 1), 800) - 1))::timestamp
            at time zone tz.name) as since, tz.name
    from tz
  )
  select
    date_trunc(case when p_bucket = 'week' then 'week' else 'day' end,
               (s.submitted_at at time zone b.name)::date)::date as bucket,
    count(*)::integer,
    round(avg(s.accuracy), 2),
    sum(s.correct_count)::integer,
    sum(s.incorrect_count)::integer,
    sum(s.unanswered_count)::integer
  from public.test_sessions s, bounds b
  where s.user_id = (select auth.uid()) and s.status = 'submitted' and s.submitted_at >= b.since
  group by 1
  order by 1
$$;

create function public.analytics_topics(p_days integer)
returns table (topic text, tests integer, correct integer, incorrect integer, accuracy numeric)
language sql
stable
set search_path = ''
as $$
  with tz as (select public.my_timezone() as name)
  select
    mode() within group (order by s.topic),  -- most common spelling
    count(*)::integer,
    sum(s.correct_count)::integer,
    sum(s.incorrect_count)::integer,
    case when sum(s.correct_count + s.incorrect_count) > 0
         then round(sum(s.correct_count) * 100.0 / sum(s.correct_count + s.incorrect_count), 2) end
  from public.test_sessions s, tz
  where s.user_id = (select auth.uid()) and s.status = 'submitted'
    and s.submitted_at >= (((now() at time zone tz.name)::date - (least(greatest(p_days, 1), 800) - 1))::timestamp
                           at time zone tz.name)
  group by lower(s.topic)
  order by 2 desc
  limit 20
$$;

-- Every local day with at least one completed test (heatmap + streaks), plus "today".
create function public.activity_days()
returns table (day date, tests integer)
language sql
stable
set search_path = ''
as $$
  with tz as (select public.my_timezone() as name)
  select (s.submitted_at at time zone tz.name)::date, count(*)::integer
  from public.test_sessions s, tz
  where s.user_id = (select auth.uid()) and s.status = 'submitted'
  group by 1
  order by 1
$$;

create function public.local_today() returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone public.my_timezone())::date
$$;

revoke execute on function public.my_timezone, public.analytics_overview, public.analytics_series,
  public.analytics_topics, public.activity_days, public.local_today from public, anon;
grant execute on function public.my_timezone, public.analytics_overview, public.analytics_series,
  public.analytics_topics, public.activity_days, public.local_today to authenticated;
