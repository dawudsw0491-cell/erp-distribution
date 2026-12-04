insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'company-logos',
  'company-logos',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists company_logos_upload on storage.objects;
create policy company_logos_upload
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'company-logos'
  and (select public.has_permission('users.manage'))
);

drop policy if exists company_logos_update on storage.objects;
create policy company_logos_update
on storage.objects
for update
to authenticated
using (
  bucket_id = 'company-logos'
  and (select public.has_permission('users.manage'))
)
with check (
  bucket_id = 'company-logos'
  and (select public.has_permission('users.manage'))
);

drop policy if exists company_logos_delete on storage.objects;
create policy company_logos_delete
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'company-logos'
  and (select public.has_permission('users.manage'))
);
