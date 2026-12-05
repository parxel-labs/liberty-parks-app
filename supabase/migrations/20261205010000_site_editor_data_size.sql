-- The site editor also stores whole datasets (the parks and their map pins)
-- as one value, which is larger than a piece of page text. Raise the limit
-- from 20,000 to 500,000 characters. Only admins can write these values.

alter table public.site_content drop constraint if exists site_content_value_check;

alter table public.site_content
  add constraint site_content_value_check check (length(value) <= 500000);

alter table public.site_content_drafts drop constraint if exists site_content_drafts_value_check;

alter table public.site_content_drafts
  add constraint site_content_drafts_value_check check (value is null or length(value) <= 500000);

-- Rollback. Do not run this with the statements above.
--
-- alter table public.site_content drop constraint if exists site_content_value_check;
-- alter table public.site_content add constraint site_content_value_check check (length(value) <= 20000);
-- alter table public.site_content_drafts drop constraint if exists site_content_drafts_value_check;
-- alter table public.site_content_drafts add constraint site_content_drafts_value_check check (value is null or length(value) <= 20000);
