-- Phase 2: exams, topics, question bank, test sessions, snapshots, attempts, reference files.
--
-- Access model:
--   * Clients (anon key + user JWT) may only SELECT their own rows. Every write goes through
--     SECURITY DEFINER functions (later migrations) or the server's service role.
--   * question_bank holds answer keys, so clients cannot read it at all.
--   * Answer keys for a test live in test_session_answer_keys, readable only after submission.

-- ---------------------------------------------------------------------------
-- Profiles: validate time zone (analytics/streaks depend on it).
-- ---------------------------------------------------------------------------
create function public.validate_profile_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'invalid_timezone' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger profiles_validate_timezone
  before insert or update of timezone on public.profiles
  for each row execute function public.validate_profile_timezone();

-- ---------------------------------------------------------------------------
-- Reference data: exams and topics (suggestions for the selectors; custom values allowed).
-- ---------------------------------------------------------------------------
create table public.exams (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid references public.exams (id) on delete cascade,
  name text not null,
  parent_topic_id uuid references public.topics (id) on delete set null,
  created_at timestamptz not null default now(),
  unique nulls not distinct (exam_id, name)
);

alter table public.exams enable row level security;
alter table public.topics enable row level security;
revoke all on public.exams, public.topics from anon, authenticated;
grant select on public.exams, public.topics to authenticated;
create policy "exams_read" on public.exams for select to authenticated using (true);
create policy "topics_read" on public.topics for select to authenticated using (true);

insert into public.exams (name, slug) values
  ('SSC CGL', 'ssc-cgl'),
  ('SSC CHSL', 'ssc-chsl'),
  ('SSC MTS', 'ssc-mts'),
  ('SSC CPO', 'ssc-cpo'),
  ('UPSC CSE Prelims', 'upsc-cse-prelims'),
  ('IBPS PO', 'ibps-po'),
  ('IBPS Clerk', 'ibps-clerk'),
  ('SBI PO', 'sbi-po'),
  ('RRB NTPC', 'rrb-ntpc'),
  ('CDS', 'cds'),
  ('NDA', 'nda');

insert into public.topics (name) values
  ('English Language'), ('Vocabulary'), ('Grammar'), ('Reading Comprehension'),
  ('Idioms and Phrases'), ('One-word Substitution'),
  ('Ancient History'), ('Medieval History'), ('Modern History'),
  ('Indian Polity'), ('Indian Geography'), ('World Geography'), ('Indian Economy'),
  ('General Science'), ('Physics'), ('Chemistry'), ('Biology'),
  ('Static GK'), ('Current Affairs'), ('Quantitative Aptitude'),
  ('Reasoning'), ('Computer Awareness');

-- ---------------------------------------------------------------------------
-- Reference files (uploads). Created before question_bank for the FK.
-- ---------------------------------------------------------------------------
create table public.reference_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  storage_path text not null unique,
  original_filename text not null,
  mime_type text not null
    check (mime_type in ('application/pdf', 'image/png', 'image/jpeg', 'image/webp')),
  file_size_bytes bigint not null check (file_size_bytes > 0),
  processing_status text not null default 'uploaded'
    check (processing_status in ('uploaded', 'processing', 'ready', 'failed')),
  processing_error text,
  extracted_text text,
  page_count integer,
  created_at timestamptz not null default now()
);

create index reference_files_user_idx on public.reference_files (user_id, created_at desc);

alter table public.reference_files enable row level security;
revoke all on public.reference_files from anon, authenticated;
grant select, delete on public.reference_files to authenticated;
create policy "reference_files_select_own" on public.reference_files
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "reference_files_delete_own" on public.reference_files
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Question bank. Database-level backstop for the MCQ rules the app validates.
-- ---------------------------------------------------------------------------
-- Exactly keys A-D, each a non-empty string, all four distinct (case/whitespace-insensitive).
create function public.mcq_options_valid(o jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when jsonb_typeof(o) is distinct from 'object' then false
    else
      (select array_agg(k order by k) from jsonb_object_keys(o) as k) = array['A', 'B', 'C', 'D']
      and (select bool_and(jsonb_typeof(o -> k) = 'string' and btrim(o ->> k) <> '')
           from unnest(array['A', 'B', 'C', 'D']) as k)
      and (select count(distinct lower(regexp_replace(btrim(o ->> k), '\s+', ' ', 'g')))
           from unnest(array['A', 'B', 'C', 'D']) as k) = 4
  end
$$;

create table public.question_bank (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references auth.users (id) on delete cascade,
  exam_name text not null check (length(btrim(exam_name)) between 1 and 100),
  topic text not null check (length(btrim(topic)) between 1 and 100),
  difficulty text not null
    check (difficulty in ('Moderate', 'Hard', 'Very Hard', 'Extremely Hard')),
  question_text text not null check (length(btrim(question_text)) between 1 and 6000),
  question_type text not null default 'other',
  options jsonb not null check (public.mcq_options_valid(options)),
  correct_option text not null check (correct_option in ('A', 'B', 'C', 'D')),
  explanation text not null check (length(btrim(explanation)) > 0),
  topic_tag text,
  language text not null default 'English',
  source_type text not null
    check (source_type in ('generated', 'reference_based', 'user_imported', 'admin_created')),
  source_file_id uuid references public.reference_files (id) on delete set null,
  source_ref text,
  normalized_fingerprint text not null,
  visibility text not null default 'private' check (visibility in ('private', 'shared')),
  created_at timestamptz not null default now()
);

-- One copy of a question per owner (layer-2 exact duplicate detection).
create unique index question_bank_owner_fingerprint_idx
  on public.question_bank (created_by, normalized_fingerprint);
create index question_bank_fingerprint_idx on public.question_bank (normalized_fingerprint);
create index question_bank_scope_idx
  on public.question_bank (lower(exam_name), lower(topic), created_at desc);
create index question_bank_difficulty_idx on public.question_bank (difficulty);

-- Policy: no client access (answer keys). The server reads it with the service role, scoped
-- to the requesting user, and 'shared' rows are reserved for a future admin-curated bank.
alter table public.question_bank enable row level security;
revoke all on public.question_bank from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Test sessions, immutable question snapshots, answer keys, attempts.
-- ---------------------------------------------------------------------------
create table public.test_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  exam_name text not null,
  topic text not null,
  difficulty text not null
    check (difficulty in ('Moderate', 'Hard', 'Very Hard', 'Extremely Hard', 'Mixed')),
  question_count integer not null check (question_count between 1 and 200),
  duration_seconds integer not null check (duration_seconds between 60 and 21600),
  status text not null default 'ready'
    check (status in ('draft', 'ready', 'in_progress', 'submitted', 'expired', 'failed')),
  test_type text not null check (test_type in ('generated', 'revision', 'imported')),
  -- Scoring rule used for this session (MVP: +1 / 0 / 0).
  scoring jsonb not null default '{"correct": 1, "incorrect": 0, "unanswered": 0}',
  started_at timestamptz,
  submitted_at timestamptz,
  score numeric,
  max_score numeric,
  correct_count integer,
  incorrect_count integer,
  unanswered_count integer,
  accuracy numeric,
  time_taken_seconds integer,
  idempotency_key text,
  source_test_session_id uuid references public.test_sessions (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);

create index test_sessions_user_created_idx on public.test_sessions (user_id, created_at desc);
create index test_sessions_user_submitted_idx
  on public.test_sessions (user_id, submitted_at desc) where status = 'submitted';

create table public.test_session_questions (
  id uuid primary key default gen_random_uuid(),
  test_session_id uuid not null references public.test_sessions (id) on delete cascade,
  question_bank_id uuid references public.question_bank (id) on delete set null,
  position integer not null check (position >= 1),
  -- {question_text, options{A..D}, question_type, topic_tag, source_type, source_ref}. No answer.
  question_snapshot jsonb not null,
  unique (test_session_id, position),
  -- No question twice in one session (incl. revision sessions).
  unique (test_session_id, question_bank_id)
);

create table public.test_session_answer_keys (
  test_session_question_id uuid primary key
    references public.test_session_questions (id) on delete cascade,
  test_session_id uuid not null references public.test_sessions (id) on delete cascade,
  correct_option text not null check (correct_option in ('A', 'B', 'C', 'D')),
  explanation text not null
);

create index test_session_answer_keys_session_idx
  on public.test_session_answer_keys (test_session_id);

create table public.question_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  test_session_id uuid not null references public.test_sessions (id) on delete cascade,
  test_session_question_id uuid not null unique
    references public.test_session_questions (id) on delete cascade,
  selected_option text check (selected_option in ('A', 'B', 'C', 'D')),
  marked_for_review boolean not null default false,
  is_correct boolean,
  answered_at timestamptz,
  attempt_type text not null check (attempt_type in ('initial', 'revision')),
  created_at timestamptz not null default now()
);

create index question_attempts_session_idx on public.question_attempts (test_session_id);
create index question_attempts_user_idx on public.question_attempts (user_id, created_at desc);

alter table public.test_sessions enable row level security;
alter table public.test_session_questions enable row level security;
alter table public.test_session_answer_keys enable row level security;
alter table public.question_attempts enable row level security;

revoke all on public.test_sessions, public.test_session_questions,
  public.test_session_answer_keys, public.question_attempts from anon, authenticated;
grant select on public.test_sessions, public.test_session_questions,
  public.test_session_answer_keys, public.question_attempts to authenticated;

create policy "test_sessions_select_own" on public.test_sessions
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "test_session_questions_select_own" on public.test_session_questions
  for select to authenticated using (
    exists (select 1 from public.test_sessions s
            where s.id = test_session_id and s.user_id = (select auth.uid()))
  );

-- Answer keys only after submission.
create policy "answer_keys_select_own_submitted" on public.test_session_answer_keys
  for select to authenticated using (
    exists (select 1 from public.test_sessions s
            where s.id = test_session_id and s.user_id = (select auth.uid())
              and s.status = 'submitted')
  );

create policy "question_attempts_select_own" on public.question_attempts
  for select to authenticated using ((select auth.uid()) = user_id);
