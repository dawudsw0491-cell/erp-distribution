-- Keep the sales-view SELECT policy separate from company-profile write permissions.
drop policy if exists company_profile_manage on public.company_profile;
create policy company_profile_insert on public.company_profile
for insert to authenticated
with check (public.has_permission('users.manage'));
create policy company_profile_update on public.company_profile
for update to authenticated
using (public.has_permission('users.manage'))
with check (public.has_permission('users.manage'));
