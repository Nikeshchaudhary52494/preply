-- Profiles: one row per auth user, created and kept in sync by a trigger on auth.users.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  email text,
  avatar_url text,
  timezone text not null default 'Asia/Kolkata',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Users see and update only their own row. No insert/delete policies:
-- rows are created by the trigger and removed by cascade from auth.users.
create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Supabase grants ALL on public tables to anon/authenticated by default; narrow it.
-- Identity fields come from Google and are not user-editable; only timezone is.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (timezone) on public.profiles to authenticated;

-- Reusable updated_at stamp.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create the profile on first sign-in; refresh name/email/avatar on later sign-ins.
-- Never touches user-owned fields (timezone). Idempotent via ON CONFLICT.
create function public.sync_profile_from_auth()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do update
    set email = excluded.email,
        display_name = excluded.display_name,
        avatar_url = excluded.avatar_url
    where (profiles.email, profiles.display_name, profiles.avatar_url)
      is distinct from (excluded.email, excluded.display_name, excluded.avatar_url);
  return new;
end;
$$;

revoke execute on function public.sync_profile_from_auth() from public, anon, authenticated;

create trigger on_auth_user_sync_profile
  after insert or update of email, raw_user_meta_data on auth.users
  for each row execute function public.sync_profile_from_auth();
