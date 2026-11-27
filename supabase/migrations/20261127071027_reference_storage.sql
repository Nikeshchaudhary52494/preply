-- Phase 7: private bucket for reference uploads. Objects live under "<user_id>/..." and are
-- only reachable by their owner (or via short-lived signed URLs the server creates).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reference-files', 'reference-files', false, 8388608,
        array['application/pdf', 'image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "reference_files_owner_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'reference-files' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "reference_files_owner_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'reference-files' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "reference_files_owner_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'reference-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
