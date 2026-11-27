-- Profiles: trigger sync + RLS isolation between two users. Run: npm run test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Two users signing in for the first time.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.test',
   '{"full_name": "User A", "avatar_url": "https://img.example/a.png"}'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.test',
   '{"name": "User B"}');

select results_eq(
  $$ select id, display_name from public.profiles
     where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')
     order by id $$,
  $$ values ('00000000-0000-0000-0000-00000000000a'::uuid, 'User A'),
            ('00000000-0000-0000-0000-00000000000b'::uuid, 'User B') $$,
  'trigger creates one profile per new user (full_name, falling back to name)'
);

-- User A picked a timezone, then signs in again with changed Google metadata.
update public.profiles set timezone = 'Europe/London'
  where id = '00000000-0000-0000-0000-00000000000a';
update auth.users set raw_user_meta_data = '{"full_name": "User A Renamed"}'
  where id = '00000000-0000-0000-0000-00000000000a';

select results_eq(
  $$ select display_name, avatar_url, timezone,
            (select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-00000000000a')
     from public.profiles where id = '00000000-0000-0000-0000-00000000000a' $$,
  $$ values ('User A Renamed', null::text, 'Europe/London', 1) $$,
  'later sign-ins refresh Google fields, keep timezone, never duplicate the row'
);

-- Act as user A.
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000a", "role": "authenticated"}';

select results_eq(
  $$ select id from public.profiles $$,
  $$ values ('00000000-0000-0000-0000-00000000000a'::uuid) $$,
  'user A sees only their own profile'
);
select is_empty(
  $$ select 1 from public.profiles where id = '00000000-0000-0000-0000-00000000000b' $$,
  'user A cannot read user B''s profile'
);
select is_empty(
  $$ update public.profiles set timezone = 'UTC'
     where id = '00000000-0000-0000-0000-00000000000b' returning 1 $$,
  'user A cannot update user B''s profile'
);
select lives_ok(
  $$ update public.profiles set timezone = 'Asia/Tokyo'
     where id = '00000000-0000-0000-0000-00000000000a' $$,
  'user A can update their own timezone'
);
select throws_ok(
  $$ update public.profiles set email = 'x@evil.test'
     where id = '00000000-0000-0000-0000-00000000000a' $$,
  '42501', null, 'user A cannot change their own email'
);
select throws_ok(
  $$ update public.profiles set display_name = 'Spoofed'
     where id = '00000000-0000-0000-0000-00000000000a' $$,
  '42501', null, 'user A cannot change their own display name'
);
select throws_ok(
  $$ insert into public.profiles (id) values (gen_random_uuid()) $$,
  '42501', null, 'users cannot insert profiles directly'
);
select throws_ok(
  $$ delete from public.profiles where id = '00000000-0000-0000-0000-00000000000a' $$,
  '42501', null, 'users cannot delete profiles directly'
);

-- Act as user B: sees only their row, untouched by A's attempted update.
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000b", "role": "authenticated"}';

select results_eq(
  $$ select id, timezone from public.profiles $$,
  $$ values ('00000000-0000-0000-0000-00000000000b'::uuid, 'Asia/Kolkata') $$,
  'user B sees only their own profile, unchanged by user A'
);

-- Signed-out visitor.
set local role anon;

select throws_ok(
  $$ select * from public.profiles $$,
  '42501', null, 'anon cannot read profiles'
);

select * from finish();
rollback;
