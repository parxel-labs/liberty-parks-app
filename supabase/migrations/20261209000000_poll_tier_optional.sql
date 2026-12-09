-- Polls no longer have tiers (small/medium/big vote targets). Keep the
-- column and its existing values, but stop requiring it so new polls can
-- be created without one.

alter table public.polls alter column tier drop not null;

-- Rollback. Do not run this with the statement above.
--
-- update public.polls set tier = 'small' where tier is null;
-- alter table public.polls alter column tier set not null;
