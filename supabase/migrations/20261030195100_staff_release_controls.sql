-- Maintenance mode only staff can change, plus staff edit/delete access
-- for announcements, reports, and report photos.

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and admin = true
  );
$$;

revoke all on function public.is_staff() from public;
grant execute on function public.is_staff() to anon, authenticated;

create table if not exists public.app_settings (
  id integer primary key default 1 check (id = 1),
  maintenance_mode boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id, maintenance_mode)
values (1, false)
on conflict (id) do nothing;

alter table public.app_settings enable row level security;

drop policy if exists "Anyone can read app settings" on public.app_settings;
create policy "Anyone can read app settings"
on public.app_settings
for select
to anon, authenticated
using (true);

drop policy if exists "Admins can update app settings" on public.app_settings;
create policy "Admins can update app settings"
on public.app_settings
for update
to authenticated
using (public.is_staff())
with check (id = 1 and public.is_staff());

revoke insert, delete, truncate on table public.app_settings from anon, authenticated;
grant select on table public.app_settings to anon, authenticated;
grant update on table public.app_settings to authenticated;

alter table public.announcements
  add column if not exists hidden boolean not null default false;

drop policy if exists "Anyone can read visible announcements" on public.announcements;
create policy "Anyone can read visible announcements"
on public.announcements
for select
to anon, authenticated
using (not hidden or public.is_staff());

drop policy if exists "Admins can insert announcements" on public.announcements;
create policy "Admins can insert announcements"
on public.announcements
for insert
to authenticated
with check (public.is_staff());

drop policy if exists "Admins can update announcements" on public.announcements;
create policy "Admins can update announcements"
on public.announcements
for update
to authenticated
using (public.is_staff())
with check (public.is_staff());

drop policy if exists "Admins can delete announcements" on public.announcements;
create policy "Admins can delete announcements"
on public.announcements
for delete
to authenticated
using (public.is_staff());

create or replace function public.hidden_announcement_ids()
returns setof text
language sql
stable
security definer
set search_path = public
as $$
  select gmail_id from public.announcements where hidden = true;
$$;

revoke all on function public.hidden_announcement_ids() from public;
grant execute on function public.hidden_announcement_ids() to anon, authenticated;

drop policy if exists "Admins can read all reports" on public.reports;
create policy "Admins can read all reports"
on public.reports
for select
to authenticated
using (public.is_staff());

drop policy if exists "Admins can update reports" on public.reports;
create policy "Admins can update reports"
on public.reports
for update
to authenticated
using (public.is_staff())
with check (public.is_staff());

drop policy if exists "Admins can delete reports" on public.reports;
create policy "Admins can delete reports"
on public.reports
for delete
to authenticated
using (public.is_staff());

insert into storage.buckets (id, name, public)
values ('report-images', 'report-images', true)
on conflict (id) do nothing;

drop policy if exists "Allow public access to report-images" on storage.objects;
create policy "Allow public access to report-images"
on storage.objects
for select
to public
using (bucket_id = 'report-images');

drop policy if exists "Allow public uploads to report-images" on storage.objects;
create policy "Allow public uploads to report-images"
on storage.objects
for insert
to public
with check (bucket_id = 'report-images');

drop policy if exists "Admins can delete report images" on storage.objects;
create policy "Admins can delete report images"
on storage.objects
for delete
to authenticated
using (bucket_id = 'report-images' and public.is_staff());
