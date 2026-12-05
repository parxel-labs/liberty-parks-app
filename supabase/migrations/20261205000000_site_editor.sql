-- Site editor: lets admins change the site's text, photos and homepage
-- sections from the site itself.
--
-- site_content          published values, readable by everyone
-- site_content_drafts   unpublished edits, admins only
-- site_content_history  one row per published change, admins only
--
-- A value of null in a draft means "go back to the text in the code".
-- Edits only reach site_content through publish_site_content(), which
-- checks is_staff() itself.

create table if not exists public.site_content (
  key text primary key check (key ~ '^[a-z0-9][a-z0-9_.:-]{0,119}$'),
  value text not null check (length(value) <= 20000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

create table if not exists public.site_content_drafts (
  key text primary key check (key ~ '^[a-z0-9][a-z0-9_.:-]{0,119}$'),
  value text check (value is null or length(value) <= 20000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null default auth.uid()
);

create table if not exists public.site_content_history (
  id bigint generated always as identity primary key,
  key text not null,
  value text,
  previous_value text,
  published_at timestamptz not null default now(),
  published_by uuid references auth.users (id) on delete set null
);

create index if not exists site_content_history_published_at_idx
  on public.site_content_history (published_at desc);

alter table public.site_content enable row level security;

alter table public.site_content_drafts enable row level security;

alter table public.site_content_history enable row level security;

-- Published content: everyone reads, nobody writes directly.
drop policy if exists "Anyone can read site content" on public.site_content;

create policy "Anyone can read site content"
on public.site_content
for select
to anon, authenticated
using (true);

revoke insert, update, delete, truncate on table public.site_content from anon, authenticated;

-- Drafts: admins only.
drop policy if exists "Admins manage site content drafts" on public.site_content_drafts;

create policy "Admins manage site content drafts"
on public.site_content_drafts
for all
to authenticated
using (public.is_staff())
with check (public.is_staff());

revoke all on table public.site_content_drafts from anon;

revoke truncate on table public.site_content_drafts from authenticated;

-- History: admins read; rows are only written by publish_site_content().
drop policy if exists "Admins read site content history" on public.site_content_history;

create policy "Admins read site content history"
on public.site_content_history
for select
to authenticated
using (public.is_staff());

revoke all on table public.site_content_history from anon;

revoke insert, update, delete, truncate on table public.site_content_history from authenticated;

-- Publish every draft at once. Returns how many changes were published.
create or replace function public.publish_site_content()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  published integer;
begin
  if not public.is_staff() then
    raise exception 'Only admins can publish site changes' using errcode = '42501';
  end if;

  -- Skip drafts that match what is already published.
  delete from public.site_content_drafts d
  using public.site_content c
  where c.key = d.key and c.value is not distinct from d.value;

  delete from public.site_content_drafts d
  where d.value is null
    and not exists (select 1 from public.site_content c where c.key = d.key);

  insert into public.site_content_history (key, value, previous_value, published_by)
  select d.key, d.value, c.value, auth.uid()
  from public.site_content_drafts d
  left join public.site_content c on c.key = d.key;

  get diagnostics published = row_count;

  delete from public.site_content c
  using public.site_content_drafts d
  where d.key = c.key and d.value is null;

  insert into public.site_content (key, value, updated_at, updated_by)
  select d.key, d.value, now(), auth.uid()
  from public.site_content_drafts d
  where d.value is not null
  on conflict (key) do update
  set value = excluded.value,
      updated_at = excluded.updated_at,
      updated_by = excluded.updated_by;

  delete from public.site_content_drafts where true;

  return published;
end;
$$;

revoke all on function public.publish_site_content() from public, anon;

grant execute on function public.publish_site_content() to authenticated;

-- Images uploaded from the editor. Public to read, admins to write.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'site-images',
  'site-images',
  true,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']::text[]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Admins upload site images" on storage.objects;

create policy "Admins upload site images"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'site-images'
  and public.is_staff()
  and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
);

drop policy if exists "Admins delete site images" on storage.objects;

create policy "Admins delete site images"
on storage.objects
for delete
to authenticated
using (bucket_id = 'site-images' and public.is_staff());

-- Rollback. Do not run this with the statements above.
--
-- drop policy if exists "Admins delete site images" on storage.objects;
-- drop policy if exists "Admins upload site images" on storage.objects;
-- delete from storage.buckets where id = 'site-images';
-- drop function if exists public.publish_site_content();
-- drop table if exists public.site_content_history;
-- drop table if exists public.site_content_drafts;
-- drop table if exists public.site_content;
