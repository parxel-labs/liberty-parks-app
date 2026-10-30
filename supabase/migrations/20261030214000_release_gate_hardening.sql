-- Release-gate hardening. Idempotent. Apply with the staff release-controls
-- migration, not instead of it. Does not insert seed rows.

-- a. Residents can only store a pending report. Service role and other
-- non-app roles, including the submit-report function, are not rejected.
-- The function is security invoker so current_user is the inserting role.
-- A security definer function would see the owner and would never reject.

create or replace function public.enforce_pending_report_status()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated')
     and new.status is distinct from 'pending'::public.report_state then
    raise exception 'reports must be submitted as pending';
  end if;

  return new;
end $$;

drop trigger if exists reports_force_pending_status on public.reports;

create trigger reports_force_pending_status
before insert on public.reports
for each row
execute function public.enforce_pending_report_status();

drop policy if exists "All users can submit reports" on public.reports;

create policy "All users can submit reports"
on public.reports
for insert
to public
with check (
  park_id is not null
  and type_of_issue is not null
  and brief_description is not null
  and detailed_description is not null
  and status = 'pending'::public.report_state
);

-- b. Anonymous and signed-in clients must not run these security-definer
-- functions. Dev already has explicit execute grants for postgres and
-- service_role (proacl includes postgres=X and service_role=X). Those grants
-- survive a revoke from public, anon, and authenticated. The grants below
-- are repeated so a database whose only grant is to public still lets the
-- cron role and submit-report's service role call the functions.
-- pg_cron is not installed on dev, so this file does not schedule a job.

revoke execute on function public.delete_expired_events() from public, anon, authenticated;
grant execute on function public.delete_expired_events() to postgres;

revoke execute on function public.check_rate_limit(text, text, integer, interval) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, text, integer, interval) to service_role;
grant execute on function public.check_rate_limit(text, text, integer, interval) to postgres;

-- c. Sign-up inserts profiles through public.handle_new_user(), which is
-- security definer and owned by postgres. The app client only selects
-- profiles. Revoking these grants does not remove the owner's insert right.

revoke insert, delete, truncate on table public.profiles from anon, authenticated;

-- d. 10 MB and the four image types. The bucket columns are what the Storage
-- API enforces. The insert policy repeats the check. No object is stored in
-- this bucket on dev, so metadata keys are the Storage API's size and
-- mimetype fields, not values read from an existing row.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'report-images',
  'report-images',
  true,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic']::text[]
)
on conflict (id) do update
set file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- The bucket limits above are what the Storage API enforces. The metadata
-- predicates below repeat them. If a real upload fails because metadata has
-- no size or mimetype key, drop those predicates and keep the bucket limits.

drop policy if exists "Allow public uploads to report-images" on storage.objects;

create policy "Allow public uploads to report-images"
on storage.objects
for insert
to public
with check (
  bucket_id = 'report-images'
  and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp', 'heic')
  and coalesce(metadata->>'mimetype', '') in (
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/heic'
  )
  and coalesce(metadata->>'size', '') ~ '^[0-9]+$'
  and (metadata->>'size')::bigint > 0
  and (metadata->>'size')::bigint <= 10485760
);

-- Rollback. Do not run this with the statements above.
--
-- drop trigger if exists reports_force_pending_status on public.reports;
-- drop function if exists public.enforce_pending_report_status();
--
-- drop policy if exists "All users can submit reports" on public.reports;
-- create policy "All users can submit reports"
-- on public.reports
-- for insert
-- to public
-- with check (
--   park_id is not null
--   and type_of_issue is not null
--   and brief_description is not null
--   and detailed_description is not null
-- );
--
-- grant execute on function public.delete_expired_events() to public, anon, authenticated;
-- grant execute on function public.check_rate_limit(text, text, integer, interval) to public, anon, authenticated;
--
-- grant insert, delete, truncate on table public.profiles to anon, authenticated;
--
-- update storage.buckets
-- set file_size_limit = null,
--     allowed_mime_types = null
-- where id = 'report-images';
--
-- drop policy if exists "Allow public uploads to report-images" on storage.objects;
-- create policy "Allow public uploads to report-images"
-- on storage.objects
-- for insert
-- to public
-- with check (bucket_id = 'report-images');
