-- Records each user's acceptance of the Terms of Service and Privacy
-- Policy. One row per user per terms version, so changing the version in
-- the app (src/config/legal.ts) asks everyone to accept again.
--
-- Rows are only written by accept_terms(), which uses the caller's own
-- user id. Users can read their own rows; admins can read all of them.

create table if not exists public.terms_acceptances (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  terms_version text not null check (length(terms_version) between 1 and 40),
  accepted_at timestamptz not null default now(),
  unique (user_id, terms_version)
);

alter table public.terms_acceptances enable row level security;

drop policy if exists "Users read their own terms acceptances" on public.terms_acceptances;

create policy "Users read their own terms acceptances"
on public.terms_acceptances
for select
to authenticated
using (user_id = auth.uid() or public.is_staff());

revoke all on table public.terms_acceptances from anon;

revoke insert, update, delete, truncate on table public.terms_acceptances from authenticated;

create or replace function public.accept_terms(p_version text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to accept the terms' using errcode = '42501';
  end if;

  insert into public.terms_acceptances (user_id, terms_version)
  values (auth.uid(), p_version)
  on conflict (user_id, terms_version) do nothing;
end;
$$;

revoke all on function public.accept_terms(text) from public, anon;

grant execute on function public.accept_terms(text) to authenticated;

-- Rollback. Do not run this with the statements above.
--
-- drop function if exists public.accept_terms(text);
-- drop table if exists public.terms_acceptances;
