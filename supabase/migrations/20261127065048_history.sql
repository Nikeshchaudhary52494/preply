-- Phase 4: test history with filters, and the per-test series for analytics.
-- Dates are local calendar dates in the caller's profile time zone.

create function public.test_history(
  p_search text default null,
  p_from date default null,
  p_to date default null,
  p_result text default null,   -- high (>=75%), mid (50-75%), low (<50%), na (nothing answered)
  p_type text default null,     -- generated | imported | revision
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  id uuid, exam_name text, topic text, difficulty text, test_type text, status text,
  question_count integer, score numeric, max_score numeric, accuracy numeric,
  time_taken_seconds integer, duration_seconds integer, created_at timestamptz,
  submitted_at timestamptz, total_count bigint
)
language sql
stable
set search_path = ''
as $$
  with tz as (select public.my_timezone() as name)
  select s.id, s.exam_name, s.topic, s.difficulty, s.test_type, s.status, s.question_count,
         s.score, s.max_score, s.accuracy, s.time_taken_seconds, s.duration_seconds,
         s.created_at, s.submitted_at, count(*) over ()
  from public.test_sessions s, tz
  where s.user_id = (select auth.uid())
    and (p_search is null or s.exam_name ilike '%' || p_search || '%' or s.topic ilike '%' || p_search || '%')
    and (p_from is null or coalesce(s.submitted_at, s.created_at) >= (p_from::timestamp at time zone tz.name))
    and (p_to is null or coalesce(s.submitted_at, s.created_at) < ((p_to + 1)::timestamp at time zone tz.name))
    and (p_type is null or s.test_type = p_type)
    and (p_result is null
         or (p_result = 'high' and s.accuracy >= 75)
         or (p_result = 'mid' and s.accuracy >= 50 and s.accuracy < 75)
         or (p_result = 'low' and s.accuracy < 50)
         or (p_result = 'na' and s.status = 'submitted' and s.accuracy is null))
  order by coalesce(s.submitted_at, s.created_at) desc
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
$$;

-- Submitted tests in the last p_days local days, oldest first (max 200 most recent).
create function public.analytics_tests(p_days integer)
returns table (id uuid, submitted_at timestamptz, topic text, accuracy numeric, score numeric, max_score numeric)
language sql
stable
set search_path = ''
as $$
  with tz as (select public.my_timezone() as name),
  recent as (
    select s.id, s.submitted_at, s.topic, s.accuracy, s.score, s.max_score
    from public.test_sessions s, tz
    where s.user_id = (select auth.uid()) and s.status = 'submitted'
      and s.submitted_at >= (((now() at time zone tz.name)::date - (least(greatest(p_days, 1), 800) - 1))::timestamp
                             at time zone tz.name)
    order by s.submitted_at desc
    limit 200
  )
  select * from recent order by submitted_at
$$;

revoke execute on function public.test_history, public.analytics_tests from public, anon;
grant execute on function public.test_history, public.analytics_tests to authenticated;
