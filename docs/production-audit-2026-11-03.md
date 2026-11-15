# Production read-only audit, 2026-11-03

No migrations were applied. No functions were deployed. No secrets were changed. Every database fact below comes from a `SELECT` against one project.

## a. Project

| | |
| --- | --- |
| Name | Liberty Township Parks App |
| Ref | `ptcjgovqkmlmgbcgllnp` |
| Region | us-east-2 |
| Status | ACTIVE_HEALTHY |
| Postgres | 17.6.1.063 |

The same account also has **Liberty Township Parks Dev**, ref `tryfzvaxwjwniijfscno`. That project was not queried for this audit.

## b. Release-gate catalog script

The script is the read-only catalog check from the dev review. It was not edited. One branch, `a. app_settings RLS on`, returned no row because its `FROM pg_class` matches nothing when the table is absent. A separate query, `select to_regclass('public.app_settings')`, returned null.

Two PASS rows for `app_settings` are true only because the missing table has no grants and no insert/delete policies. They are not evidence that a settings table is locked down.

| Item | Result | Evidence |
| --- | --- | --- |
| a. app_settings RLS on | no row | `to_regclass('public.app_settings')` is null. The script's `FROM pg_class` matched nothing. |
| a. app_settings public select | FAIL | no select policy |
| a. app_settings update requires is_staff | FAIL | no update policy |
| a. app_settings no insert or delete policy | PASS | insert/delete policies: none |
| a. anon/authenticated lack insert and delete grants | PASS | no grants |
| b. profiles admin-change trigger | PASS | `block_admin_self_change` |
| b. trigger rejects admin column changes from app roles | PASS | function body matches both `new.admin is distinct from old.admin` and `current_user in ('anon', 'authenticated')` |
| b. profile update policy is own row only | PASS | `Users can update own profile` qual `(auth.uid() = id)`, check null |
| c. residents read only in_progress and resolved | PASS | `Enable read access for all users` qual `status = ANY (ARRAY['in_progress'::report_state, 'resolved'::report_state])` |
| c. insert forces status = pending | FAIL | `All users can submit reports` check is the four NOT NULL fields only. No `pending`. |
| c. report update and delete are staff only | FAIL | none |
| d. announcements: staff writes, public read respects hidden | FAIL | none |
| d. polls: admin write expression, public read has no hidden flag | PASS | script text only; live policies are listed in section 6 |
| e. only staff can delete report-images | FAIL | no delete policy |
| e. uploads limited by type and size | FAIL | `public=true file_size_limit=null allowed_mime_types=null` insert check `(bucket_id = 'report-images'::text)` |
| f. check_rate_limit not executable by anon or authenticated | FAIL | anon=true, authenticated=true, security_definer=true |
| f. delete_expired_events not executable by anon or authenticated | FAIL | anon=true, authenticated=true, security_definer=true |

`public.is_staff()`, `public.hidden_announcement_ids()`, and `public.enforce_pending_report_status()` are null from `to_regprocedure`.

## Migrations applied vs the repo

`select version, name from supabase_migrations.schema_migrations order by version`:

| Version | Name on production |
| --- | --- |
| 20260110133707 | add_rate_limit_function |
| 20260707213143 | delete_expired_events |
| 20260707213200 | delete_expired_events_cron |
| 20261015192015 | block_admin_self_change |
| 20261015193321 | block_admin_self_change_on_insert_and_delete |

Repo files in `supabase/migrations`:

| File | On production? |
| --- | --- |
| `20260110133707_add_rate_limit_function.sql` | Yes, version `20260110133707` |
| `20260707213200_delete_expired_events_cron.sql` | Yes, version `20260707213200` |
| `enable_events_rls.sql` | No version row. The filename has no version. `public.events` has 2 policies: `Enable read access for all users` (SELECT) and `Enable insert for authenticated admin users only` (INSERT). That does not prove this file was applied. |
| `20261015191900_block_admin_self_change.sql` | No row with version `20261015191900`. Production has a different version, `20261015192015`, with the same name. |
| `20261030195100_staff_release_controls.sql` | No |
| `20261030213000_handle_new_user.sql` | No |
| `20261030214000_release_gate_hardening.sql` | No |

Applied on production and missing from the repo:

- `20260707213143` `delete_expired_events`
- `20261015192015` `block_admin_self_change` (repo has `20261015191900` instead)
- `20261015193321` `block_admin_self_change_on_insert_and_delete`

Do not replay `20260707213200`. `cron.schedule` is not idempotent, and the job already exists.

## 4. `handle_new_user`

Live `pg_get_functiondef` on production:

```sql
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
  INSERT INTO public.profiles (id, full_name, admin)
  VALUES (
    new.id,
    COALESCE(new.raw_user_meta_data->>'full_name', 'No Name'),
    false
  );
  RETURN new;
END;
$function$
```

`proconfig` is null, so `search_path` is not set. `prosecdef` is true.

Trigger on `auth.users`:

`CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user()`

Compared with `supabase/migrations/20261030213000_handle_new_user.sql`:

| | Production | Migration file |
| --- | --- | --- |
| Security definer | yes | yes |
| `search_path` | not set (`proconfig` null) | `set search_path = public` |
| `full_name` | `COALESCE(new.raw_user_meta_data->>'full_name', 'No Name')` | same |
| `admin` default in the insert | `false` | `false` |
| Trigger | `on_auth_user_created` AFTER INSERT, each row, `handle_new_user()` | same, recreated with `drop trigger if exists` |

The only difference is `search_path`.

## 5. pg_cron

`select extname from pg_extension where extname = 'pg_cron'` returned `pg_cron`.

| jobid | jobname | schedule | command | active | username |
| --- | --- | --- | --- | --- | --- |
| 1 | delete-expired-calendar-events | `0 3 * * *` | `SELECT public.delete_expired_events()` | true | postgres |

The expired-events job exists. It runs as `postgres`.

## 6. Objects the three pending migrations would change

### Staff controls (`20261030195100`)

| Object | Production now |
| --- | --- |
| `public.is_staff()` | does not exist |
| `public.app_settings` | does not exist |
| `announcements.hidden` | column does not exist. `announcements.id` is identity always (`attidentity = 'a'`). The current staff file does not set `id`. |
| `hidden_announcement_ids()` | does not exist |
| Announcement policies | 0. RLS is on (`relrowsecurity = true`). |
| Report policies | SELECT for `public`: status in `in_progress`, `resolved`. INSERT for `public`: four NOT NULL checks, no status check. No UPDATE or DELETE policy. RLS is on. |
| Report triggers | none |
| `storage.objects` for `report-images` | SELECT `Allow public access to report-images`, qual `bucket_id = 'report-images'`. INSERT `Allow public uploads to report-images`, check `bucket_id = 'report-images'`. No DELETE policy. |
| Polls | ALL `Admins can edit polls` for `public`, qual exists admin profile, `with_check` null. SELECT `Enable read access for all users`, qual `true`. |

### `handle_new_user` (`20261030213000`)

See section 4. The function and trigger already exist. The file would replace the function and recreate the same trigger, adding `search_path`.

### Hardening (`20261030214000`)

| Object | Production now | What the file changes |
| --- | --- | --- |
| Reports INSERT policy | four NOT NULL checks, no pending check | adds `status = 'pending'` |
| Reports triggers | none | adds `reports_force_pending_status` BEFORE INSERT, security invoker |
| `profiles` grants for anon and authenticated | SELECT, UPDATE, REFERENCES, TRIGGER. No INSERT, DELETE, or TRUNCATE. | `REVOKE INSERT, DELETE, TRUNCATE` (already absent) |
| Execute on `delete_expired_events` and `check_rate_limit` | anon, authenticated, service_role, and postgres can execute. Both are security definer with `search_path=public`. | revokes public, anon, and authenticated; grants postgres on both; grants service_role on `check_rate_limit` |
| `report-images` bucket | public true, `file_size_limit` null, `allowed_mime_types` null | sets 10485760 and jpeg, png, webp, heic |
| Upload policy | bucket id only | also requires extension jpg, jpeg, png, webp, or heic |

The staff file's upload policy is bucket-id only (`on conflict do nothing` for the bucket). The hardening file is what sets the size and MIME limits. If the staff file runs and the hardening file does not, uploads stay unrestricted.

### `rate_limits` and `check_rate_limit`

Columns: `id bigint not null`, `ip text not null`, `action text not null`, `created_at timestamptz default now()`.

Indexes:

- `rate_limits_pkey` unique btree (`id`)
- `idx_rate_limits_ip_action_created_at` btree (`ip`, `action`, `created_at DESC`)
- `rate_limits_ip_action_created_at_idx` btree (`ip`, `action`, `created_at`)

There is no unique key on `(ip, action)`. RLS is on. The live function body matches `20260110133707_add_rate_limit_function.sql`: count rows for that `p_ip` and `p_action` inside `p_window`, return false at `p_max`, otherwise insert `(p_ip, p_action)` and return true. `search_path` is `public`. It accepts any text as `p_ip`, including the string `global`.

## 7. Rate-limit code vs migrations

On this branch, `supabase/functions/submit-report/index.ts` defines:

- `MAX_REQUESTS = 5`, action `submit_report`
- `GLOBAL_MAX_REQUESTS = 30`, action `submit_report_global`, `p_ip` `"global"`
- address from `cf-connecting-ip`, then `sb-forwarded-for`

Those numbers and the `global` key are only in that function file. No migration file sets 5, 30, or `global`.

Production's `check_rate_limit` and `rate_limits` table already support that call. No new migration is required for the counters. The deployed production function does not make the global call. See section 8.

`docs/proposed-rate-limit-migration.sql` was not written.

## 8. Edge functions

`list_edge_functions` and `get_edge_function` could read the deployed source.

| Name | Version | Status | verify_jwt |
| --- | --- | --- | --- |
| submit-report | 12 | ACTIVE | false |
| get-emails | 21 | ACTIVE | true |

Secret names could not be listed. The Supabase CLI has no access token on this machine (`~/.supabase/access-token` is absent). The deployed source shows which names the code reads. It does not prove those secrets are set.

| Name | Read by deployed code? | Proven set on production? |
| --- | --- | --- |
| GOOGLE_CLIENT_ID | yes, `get-emails` | no |
| GOOGLE_CLIENT_SECRET | yes, `get-emails` | no |
| GOOGLE_REFRESH_TOKEN | yes, `get-emails` | no |
| ALLOWED_ORIGINS | no. Neither deployed function reads it. | no |

### `submit-report` vs `supabase/functions/submit-report/index.ts`

Different. Production version 12:

- CORS `*`
- logs every request header, which includes `Authorization`
- address is the first `x-forwarded-for` hop, then `cf-connecting-ip`
- one limit: 5 per hour for action `submit_report`
- no app-wide limit
- insert still sets `status` to `pending` through the service role

This branch:

- allowlist from `ALLOWED_ORIGINS`
- does not log headers
- address is `cf-connecting-ip`, then `sb-forwarded-for`
- 5 per hour per address and 30 per hour with `p_ip = 'global'`

### `get-emails` vs `supabase/functions/get-emails/index.ts`

Different. Production version 21:

- CORS `*`
- no origin allowlist
- no server-side cache
- does not read `announcements` or `hidden_announcement_ids`
- token and Gmail failures put the response body into the thrown error
- the catch logs the error object and returns `err.message` to the caller

This branch:

- allowlist from `ALLOWED_ORIGINS`
- 5-minute cache
- overlays hidden and edited announcements
- catch logs the error name and a short reason, not the response body
- a missing Google secret is logged by name

## 9. Counts

No names, emails, or report text.

| Table | Count |
| --- | --- |
| profiles | 10 |
| profiles with `admin = true` | 7 |
| announcements | 1 |
| polls | 3 |
| parks | 8 |
| reports | 7 |

Reports by status:

| Status | Count |
| --- | --- |
| pending | 3 |
| in_progress | 4 |

No `resolved` rows were returned. No other status was returned. `3 + 4 = 7`.

## 10. Rows the hardening migration could affect

The new report rule is BEFORE INSERT only. It does not update existing rows.

Reports whose status is not `pending`, `in_progress`, or `resolved`: 0.

`report-images` objects: 1.

| | Value |
| --- | --- |
| MIME | `application/octet-stream` (1) |
| Size | min 0, max 0. Over 10 MB: 0. Null size: 0. |
| `storage.extension(name)` | `emptyfolderplaceholder` (1) |

That object is outside the new MIME list. The migration does not delete storage objects. A later upload of that extension would fail the new insert policy.

## c. Diff, one row per pending migration

| Migration | What it assumes | What production has | Risk |
| --- | --- | --- | --- |
| `20261030195100_staff_release_controls.sql` | `announcements`, `reports`, and `report-images` exist. Policies it creates are absent or can be dropped by name. `announcements.id` is not rewritten. | Tables and the bucket exist. `is_staff`, `app_settings`, `hidden`, and `hidden_announcement_ids` do not. Announcements RLS is already on, with 0 policies. Report insert and public select policies exist and are not dropped by this file. The upload policy is dropped and recreated with the same bucket-only check. `announcements.id` is identity always, and this file does not set it. | `ADD COLUMN hidden boolean not null default false` takes a brief lock on 1 row. Those rows become `hidden = false`. Because there are no policies today, anon and authenticated have no announcement policy. After this file, non-hidden rows are readable. The 1 existing row would become readable. 7 profiles have `admin = true` and would pass `is_staff()`. The new `app_settings` row is inserted with `maintenance_mode` false. Dropping and recreating the storage policies is a short window where an upload can be denied. This file does not set size or MIME limits. |
| `20261030213000_handle_new_user.sql` | Replacing the function and recreating `on_auth_user_created` is safe. | Function and trigger already exist. Body matches except `search_path` is unset. | `CREATE OR REPLACE` keeps the same insert. The only change is `search_path = public`. `DROP TRIGGER IF EXISTS` then `CREATE TRIGGER` is a brief gap on signup. |
| `20261030214000_release_gate_hardening.sql` | Staff objects are not required except that report policies and the bucket already exist. The insert policy name is `All users can submit reports`. The upload policy name is `Allow public uploads to report-images`. `report_state` includes `pending`. Cron, if present, runs as a role that still has execute after the revoke. | Those policy names exist. `pending` is already in use (3 rows). No report trigger exists. Profile INSERT/DELETE/TRUNCATE are already revoked from anon and authenticated. Both functions are executable by anon and authenticated. The cron job is active and runs as `postgres`. The file grants `postgres` execute after the revoke, and grants `service_role` execute on `check_rate_limit`. | Existing reports are not rewritten. 0 reports are outside `pending` / `in_progress` / `resolved`. New anon or authenticated inserts of another status would raise. The service-role insert in `submit-report` sets `pending` and is not rejected. The one storage object stays. The cron job keeps its command. The file's comment says pg_cron is not installed on dev. On production it is installed. The SQL still grants `postgres`, which is the job's `username`. Do not run the older cron migration again. |

## d. Recommended apply order

Apply only these three, in this order, in one reviewed release:

1. `supabase/migrations/20261030195100_staff_release_controls.sql`
2. `supabase/migrations/20261030213000_handle_new_user.sql`
3. `supabase/migrations/20261030214000_release_gate_hardening.sql`

Do not replay `enable_events_rls.sql`, `20260110133707`, `20260707213200`, or `20261015191900`.

Nothing in those three files has to be rewritten before they run. Two cautions:

- Run the hardening file in the same release as the staff file. The staff file recreates an upload policy with no size or type check.
- After the revoke, confirm `cron.job` job 1 is still active and that `postgres` can still execute `delete_expired_events`. The hardening file grants that execute. This audit did not execute the function.

No rate-limit migration is required. Deploying this branch's `submit-report` and `get-emails` is separate from these three files and was not done here. Production is still running version 12 and version 21, described in section 8.

## e. Needs manual check

- Secret names on production. CLI is not logged in. Dashboard path: project **Liberty Township Parks App** (`ptcjgovqkmlmgbcgllnp`) → Edge Functions → Secrets. Confirm whether `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, and `ALLOWED_ORIGINS` are present. Do not copy the values into chat.
- Whether the two `public.events` policies match `enable_events_rls.sql`. This audit only counted them and recorded their names.
- The SQL body of production migrations `20260707213143`, `20261015192015`, and `20261015193321`. They are not files in this repo. Dashboard path: Database → Migrations, those three versions.
- Header order on the live production function. The deployed code prefers the first `x-forwarded-for` hop. This audit did not send a request, so it does not prove which address that hop has in production.
- After a future apply, `select maintenance_mode from public.app_settings where id = 1` should be false. The table does not exist yet, so that query cannot be run now.
- `postgres` execute on `delete_expired_events` after the hardening revoke. The file grants it. It has not been applied.
