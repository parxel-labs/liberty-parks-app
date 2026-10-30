-- Profile row for each new auth user. Matches the dev trigger
-- on_auth_user_created: AFTER INSERT on auth.users, security definer,
-- admin forced to false. search_path is pinned so the insert cannot follow
-- a caller-controlled path. Signup runs as the function owner, not as anon.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, admin)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', 'No Name'), false);
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();

-- Rollback. Do not run this with the statements above.
--
-- drop trigger if exists on_auth_user_created on auth.users;
-- drop function if exists public.handle_new_user();
