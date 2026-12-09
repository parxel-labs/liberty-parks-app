-- Park reviews: a 1-5 star rating, optional text and an optional photo.
--
-- park_reviews        one review per user per park. New reviews are
--                     'pending' and only visible to their author and
--                     admins until an admin approves them.
-- park-review-photos  public bucket. Users upload into a folder named after
--                     their own user id; admins can delete any photo.
--
-- park_id is the id used in the parks data (src/data/parkData.ts or the
-- site editor's data.parks), so it is not a foreign key.

create table if not exists public.park_reviews (
  id uuid primary key default gen_random_uuid(),
  park_id text not null check (park_id ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  body text not null default '' check (length(body) <= 1000),
  photo_path text,
  status text not null default 'pending' check (status in ('pending', 'approved')),
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  unique (park_id, user_id),
  -- Photos must be in the author's own folder with a random file name.
  constraint park_reviews_photo_path_check check (
    photo_path is null
    or photo_path ~ ('^' || user_id::text || '/[0-9a-f-]{36}\.(jpg|png|webp)$')
  )
);

create index if not exists park_reviews_park_status_idx on public.park_reviews (park_id, status);
create index if not exists park_reviews_pending_idx on public.park_reviews (created_at) where status = 'pending';

alter table public.park_reviews enable row level security;

drop policy if exists "Anyone reads approved reviews" on public.park_reviews;
create policy "Anyone reads approved reviews"
on public.park_reviews
for select
to anon, authenticated
using (status = 'approved' or user_id = auth.uid() or public.is_staff());

drop policy if exists "Users post their own reviews" on public.park_reviews;
create policy "Users post their own reviews"
on public.park_reviews
for insert
to authenticated
with check (user_id = auth.uid() and status = 'pending' and approved_at is null);

drop policy if exists "Admins approve reviews" on public.park_reviews;
create policy "Admins approve reviews"
on public.park_reviews
for update
to authenticated
using (public.is_staff())
with check (public.is_staff());

drop policy if exists "Authors and admins delete reviews" on public.park_reviews;
create policy "Authors and admins delete reviews"
on public.park_reviews
for delete
to authenticated
using (user_id = auth.uid() or public.is_staff());

revoke all on table public.park_reviews from anon;
grant select on table public.park_reviews to anon;
revoke insert, update, delete, truncate on table public.park_reviews from authenticated;
grant select, delete on table public.park_reviews to authenticated;
grant insert (park_id, rating, body, photo_path) on table public.park_reviews to authenticated;
-- Admins only change the status; the text and photo stay as the author wrote them.
grant update (status, approved_at) on table public.park_reviews to authenticated;

-- At most 10 new reviews per user per day, so deleting and re-posting
-- can't be used to flood the approval queue.
create or replace function public.limit_park_reviews()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (
    select count(*) from public.park_reviews
    where user_id = new.user_id and created_at > now() - interval '1 day'
  ) >= 10 then
    raise exception 'Too many reviews today. Please try again tomorrow.' using errcode = '54000';
  end if;
  return new;
end;
$$;

revoke all on function public.limit_park_reviews() from public, anon, authenticated;

drop trigger if exists park_reviews_limit on public.park_reviews;
create trigger park_reviews_limit
before insert on public.park_reviews
for each row execute function public.limit_park_reviews();

-- Photos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'park-review-photos',
  'park-review-photos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']::text[]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users upload their own review photos" on storage.objects;
create policy "Users upload their own review photos"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'park-review-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
  and lower(storage.extension(name)) in ('jpg', 'png', 'webp')
);

drop policy if exists "Authors and admins delete review photos" on storage.objects;
create policy "Authors and admins delete review photos"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'park-review-photos'
  and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff())
);

-- Rollback. Do not run this with the statements above.
--
-- drop policy if exists "Authors and admins delete review photos" on storage.objects;
-- drop policy if exists "Users upload their own review photos" on storage.objects;
-- delete from storage.buckets where id = 'park-review-photos';  -- only once the bucket is empty
-- drop trigger if exists park_reviews_limit on public.park_reviews;
-- drop function if exists public.limit_park_reviews();
-- drop table if exists public.park_reviews;
