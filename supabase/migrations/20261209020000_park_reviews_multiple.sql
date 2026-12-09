-- People can review the same park more than once, up to 8 new reviews
-- per person per day (was one review per park and 10 per day).

alter table public.park_reviews drop constraint if exists park_reviews_park_id_user_id_key;

create index if not exists park_reviews_user_created_idx on public.park_reviews (user_id, created_at);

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
  ) >= 8 then
    raise exception 'You can post up to 8 reviews a day. Please try again tomorrow.' using errcode = '54000';
  end if;
  return new;
end;
$$;

revoke all on function public.limit_park_reviews() from public, anon, authenticated;

-- Rollback. Do not run this with the statements above.
--
-- Only works if no one has two reviews for the same park yet:
-- alter table public.park_reviews add constraint park_reviews_park_id_user_id_key unique (park_id, user_id);
-- drop index if exists public.park_reviews_user_created_idx;
-- (and restore the limit of 10 in limit_park_reviews)
