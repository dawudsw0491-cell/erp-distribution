-- Single source of truth for legal and display identity used by company settings and sales invoices.
create table if not exists public.company_profile (
  id smallint primary key default 1 check (id = 1),
  company_name varchar(160) not null,
  legal_name varchar(200),
  logo_url text,
  address text,
  phone varchar(40),
  email varchar(160),
  website varchar(200),
  tax_number varchar(80),
  updated_by uuid references auth.users(id) on update restrict on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint company_profile_name_nonempty check (length(btrim(company_name)) > 0),
  constraint company_profile_logo_url_valid check (logo_url is null or logo_url ~* '^https?://'),
  constraint company_profile_email_valid check (email is null or email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
);

alter table public.company_profile enable row level security;
revoke all on public.company_profile from public, anon, authenticated;
grant select, insert, update on public.company_profile to authenticated;

drop policy if exists company_profile_read on public.company_profile;
create policy company_profile_read on public.company_profile
for select to authenticated
using (public.has_permission('sales.view') or public.has_permission('users.manage'));

drop policy if exists company_profile_manage on public.company_profile;
create policy company_profile_manage on public.company_profile
for all to authenticated
using (public.has_permission('users.manage'))
with check (public.has_permission('users.manage'));

comment on table public.company_profile is 'Singleton company identity used by settings and printed sales invoices. HEXACORE platform attribution remains separate.';
