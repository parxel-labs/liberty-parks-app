-- Optional picture for each multiple-choice poll option.
--
-- choices.image_url  public URL of a photo in the poll-images bucket
-- poll-images        public to read; only admins can upload or delete

alter table public.choices
  add column if not exists image_url text;

alter table public.choices drop constraint if exists choices_image_url_check;

alter table public.choices
  add constraint choices_image_url_check check (
    image_url is null
    or (
      length(image_url) <= 1000
      and image_url like 'https://%/storage/v1/object/public/poll-images/%'
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'poll-images',
  'poll-images',
  true,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']::text[]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Admins upload poll images" on storage.objects;

create policy "Admins upload poll images"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'poll-images'
  and public.is_staff()
  and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
);

drop policy if exists "Admins delete poll images" on storage.objects;

create policy "Admins delete poll images"
on storage.objects
for delete
to authenticated
using (bucket_id = 'poll-images' and public.is_staff());

-- Rollback. Do not run this with the statements above.
--
-- drop policy if exists "Admins delete poll images" on storage.objects;
-- drop policy if exists "Admins upload poll images" on storage.objects;
-- delete from storage.buckets where id = 'poll-images';
-- alter table public.choices drop constraint if exists choices_image_url_check;
-- alter table public.choices drop column if exists image_url;
