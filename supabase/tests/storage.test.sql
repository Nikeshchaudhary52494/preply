-- Private reference uploads: owners only.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a5', 'a@example.test'),
  ('00000000-0000-0000-0000-0000000000b5', 'b@example.test');
insert into storage.objects (bucket_id, name, owner_id)
values ('reference-files', '00000000-0000-0000-0000-0000000000a5/notes.pdf', '00000000-0000-0000-0000-0000000000a5');

select is((select public from storage.buckets where id = 'reference-files'), false, 'bucket is private');

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'reference-files'), 1, 'owner sees their file');

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000b5", "role": "authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'reference-files'), 0, 'other user cannot see the file');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('reference-files', '00000000-0000-0000-0000-0000000000a5/planted.pdf', '00000000-0000-0000-0000-0000000000b5') $$,
  '42501', null, 'other user cannot write into the owner''s folder');

set local role anon;
select is((select count(*)::int from storage.objects where bucket_id = 'reference-files'), 0, 'anon sees nothing');

select * from finish();
rollback;
