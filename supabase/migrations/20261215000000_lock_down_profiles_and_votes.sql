-- Lock down profiles, votes, polls, and choices, and cap report uploads.
--
-- Before this, the public anon key could read every profile (full name and
-- admin flag) and every vote with its user id, so anyone could see how each
-- named person voted. The rules for polls, choices, and voting were set in
-- the dashboard and were not in the repo.
--
-- After this:
--   profiles  each user reads and updates only their own row; admins read all.
--   voting    each user reads only their own votes and can vote only as
--             themselves, on an open poll, for an option the poll has.
--             Everyone sees totals through poll_vote_counts().
--   polls     anyone can read; only admins can write.
--   choices   anyone can read; only admins can write.
--   reports   image_url must point at the report-images bucket.
--   report-images  anonymous uploads are capped at 30 an hour in total.
--
-- Every existing policy on profiles, voting, polls, and choices is dropped
-- first, because the dashboard policies have unknown names and some of them
-- are what made the data public.

do $$
declare
  p record;
begin
  for p in
    select tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('profiles', 'voting', 'polls', 'choices')
  loop
    execute format('drop policy if exists %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- profiles ------------------------------------------------------------------

alter table public.profiles enable row level security;

create policy "Users read their own profile"
on public.profiles
for select
to authenticated
using (id = auth.uid() or public.is_staff());

-- The block_admin_self_change trigger still stops anyone changing the admin flag.
create policy "Users update their own profile"
on public.profiles
for update
to authenticated
using (id = auth.uid())
with check (id = auth.uid());

revoke all on table public.profiles from anon;
revoke insert, delete, truncate on table public.profiles from authenticated;
grant select, update on table public.profiles to authenticated;

-- polls and choices ---------------------------------------------------------

alter table public.polls enable row level security;
alter table public.choices enable row level security;

create policy "Anyone can read polls"
on public.polls
for select
to anon, authenticated
using (true);

create policy "Admins manage polls"
on public.polls
for all
to authenticated
using (public.is_staff())
with check (public.is_staff());

create policy "Anyone can read choices"
on public.choices
for select
to anon, authenticated
using (true);

create policy "Admins manage choices"
on public.choices
for all
to authenticated
using (public.is_staff())
with check (public.is_staff());

revoke insert, update, delete, truncate on table public.polls, public.choices from anon;
grant select on table public.polls, public.choices to anon, authenticated;
grant insert, update, delete on table public.polls, public.choices to authenticated;

-- voting --------------------------------------------------------------------

alter table public.voting enable row level security;

-- True when the poll is still open and the option is one it offers.
-- Votes store 'yes' or 'no' for yes/no polls and the choice text otherwise.
create or replace function public.is_valid_vote(p_poll_id uuid, p_option text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.polls p
    where p.id = p_poll_id
      and p.endtime > now()
      and (
        (p.type = 'yes_no' and p_option in ('yes', 'no'))
        or (
          p.type = 'multiple_choice'
          and exists (
            select 1 from public.choices c
            where c.poll_id = p.id and c.choice = p_option
          )
        )
      )
  );
$$;

revoke all on function public.is_valid_vote(uuid, text) from public;
grant execute on function public.is_valid_vote(uuid, text) to authenticated;

create policy "Users read their own votes"
on public.voting
for select
to authenticated
using (user_id = auth.uid());

create policy "Users cast their own votes"
on public.voting
for insert
to authenticated
with check (user_id = auth.uid() and public.is_valid_vote(poll_id, vote_option));

create policy "Users change their own votes"
on public.voting
for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid() and public.is_valid_vote(poll_id, vote_option));

-- Admins delete votes when they delete a poll's choices or the poll.
create policy "Admins delete votes"
on public.voting
for delete
to authenticated
using (public.is_staff());

revoke all on table public.voting from anon;
revoke truncate on table public.voting from authenticated;
grant select, insert, update, delete on table public.voting to authenticated;

-- Vote totals for every poll, without who voted.
create or replace function public.poll_vote_counts()
returns table (poll_id uuid, vote_option text, votes bigint)
language sql
stable
security definer
set search_path = public
as $$
  select v.poll_id, v.vote_option, count(*)::bigint
  from public.voting v
  where v.vote_option is not null
  group by v.poll_id, v.vote_option;
$$;

revoke all on function public.poll_vote_counts() from public;
grant execute on function public.poll_vote_counts() to anon, authenticated;

-- reports -------------------------------------------------------------------

-- not valid: existing rows are left alone; new and changed rows are checked.
alter table public.reports drop constraint if exists reports_image_url_check;
alter table public.reports
  add constraint reports_image_url_check check (
    image_url is null
    or (
      length(image_url) <= 1000
      and image_url like 'https://%/storage/v1/object/public/report-images/%'
    )
  ) not valid;

-- report-images uploads -----------------------------------------------------

-- Anyone may upload a report photo, which skips the submit-report rate limit.
-- Cap all uploads to the bucket at 30 an hour, the same as the report limit.
create or replace function public.report_image_uploads_allowed()
returns boolean
language sql
stable
security definer
set search_path = storage, public
as $$
  select count(*) < 30
  from storage.objects
  where bucket_id = 'report-images'
    and created_at > now() - interval '1 hour';
$$;

revoke all on function public.report_image_uploads_allowed() from public;
grant execute on function public.report_image_uploads_allowed() to anon, authenticated;

drop policy if exists "Allow public uploads to report-images" on storage.objects;
create policy "Allow public uploads to report-images"
on storage.objects
for insert
to public
with check (
  bucket_id = 'report-images'
  and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp', 'heic')
  and public.report_image_uploads_allowed()
);

-- Rollback. Do not run this with the statements above. It restores the
-- upload policy; the old dashboard policies on profiles, voting, polls, and
-- choices are not restored, because they made the data public.
--
-- drop policy if exists "Allow public uploads to report-images" on storage.objects;
-- create policy "Allow public uploads to report-images" on storage.objects for insert to public
--   with check (bucket_id = 'report-images' and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp', 'heic'));
-- drop function if exists public.report_image_uploads_allowed();
-- alter table public.reports drop constraint if exists reports_image_url_check;
-- drop function if exists public.poll_vote_counts();
-- drop function if exists public.is_valid_vote(uuid, text);
