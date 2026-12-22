# Gan shared workspace: review and staging

The existing demo at `/` stays unchanged by this staging work. `/shared` is a separate, opt-in test workspace. It is disabled when `VERCEL_ENV=production`, rejects the legacy Supabase URL in ordinary staging, and is disabled without an explicit test configuration. Do not import legacy accounts, passwords, or live data into the test project.

## What this adds

- Staff sign in through Supabase Auth. Auth owns passwords. Active roles come from `gan_profiles`, and row-level security (RLS) protects database access even when the browser does not use the app controls. A Supabase project operator provisions test accounts and roles. There is no self-registration, password listing, or service key in the browser.
- Parents can open the guest view without an account, use the three narrow submission flows, and see only open slots. They do not see other families' reports, booking names, or contact information. A guest's optional name accompanies only the relevant submission for staff. An atomic database update gives a slot to at most one requester, and the database clock rejects expired slots. Ordinary use requires no email or CAPTCHA. The gateway limits the size of requests and the number of repeated submissions from a network; it does not store raw IP addresses.
- Authorized staff view and update shared inventory and maintenance reports. Procurement can build one draft per week, link shortages, update quantities, and record partial, missing, or incorrect goods. Treasury is read-only for orders. No order, charge, or communication is sent to a vendor.
- Authorized coordinators can add volunteers without accounts, then record and correct actual activity by a stable roster ID. The database sums by the activity month. Neither bookings nor tuition discounts are inferred.

- Teachers' recurring working hours live in database revisions. An admin or shift manager enters changes in the app and publishes one complete weekly template at a time. Staff can view it; parent and unrelated roles cannot see it. Dates follow Israel time and each template takes effect from the Sunday of the current week until replaced. Publishing never changes parent duties.

## Preview setup (isolated test data only)

1. Use a separate Supabase project, not the legacy/live database. In its SQL editor apply `supabase/migrations/20261221000100_gan_shared_workspace.sql` followed by `supabase/migrations/20261222000100_gan_teacher_roster.sql`. Do not run this in production for this review.
2. In Supabase Auth, disable public sign-up, create disposable confirmed staff users, and assign their IDs in `public.gan_profiles`: `admin`, `procurement_lead`, `treasurer`, `staff`, `shift_manager`, `volunteer_coord`, or `parent`. For each user use a fictional display name and its Auth user ID. An unauthenticated guest does not need a row. An Auth user without an active profile cannot access app data.
3. In Vercel, set the following to **Preview only**, limited to `fix/gan-qa-persistence` if available. Use the staging project URL and keys everywhere in this block. The first two `NEXT_PUBLIC_*` fields are necessarily public. The Edge caller credential and rate secret are held only on the server. The Supabase service key remains inside Supabase. Enter them directly in the environment settings, not in GitHub or chat.

| Variable | Value |
| --- | --- |
| `GAN_SHARED_WORKSPACE` | `staging` |
| `NEXT_PUBLIC_GAN_STAGING_SUPABASE_URL` | Isolated project HTTPS API URL |
| `NEXT_PUBLIC_GAN_STAGING_SUPABASE_PUBLISHABLE_KEY` | Its `sb_publishable_` key |
| `GAN_STAGING_GUEST_SUPABASE_SECRET_KEY` | Its server-only `sb_secret_` key |
| `GAN_STAGING_GUEST_RATE_SECRET` | A private randomly generated secret, at least 32 characters |
| `GAN_STAGING_PUBLIC_ORIGIN` | The exact HTTPS preview origin visitors open, without a path |

4. Deploy only `gan-guest-preview` to the same Supabase project. For dashboard deployment, run `node supabase/functions/gan-guest-preview/bundle.mjs` and use its output as `index.ts`. Disable the platform's legacy JWT check for this function only, since the handler checks the dedicated credential before any operation. This credential is not a Supabase database key. Do not put a service key in the Vercel environment for this path.
5. On that protected preview, append `/shared`. Do not test the original root page against live data. Attempt two simultaneous bookings of the same disposable shift, sign in separately as staff and procurement to see guest reports, make a draft, close receiving, and correct synthetic hours in the monthly view. Verify unauthenticated users cannot read staff lists or directly invoke privileged database RPCs. Check that the live root and production settings remain as before. In the roster tab, publish fictional shifts via a manager session and verify the same times in a different staff session.

For a local test project on the same machine, `GAN_SHARED_WORKSPACE=local` requires a loopback Supabase URL and no `VERCEL_ENV`. Configure `GAN_STAGING_PUBLIC_ORIGIN` to the loopback Next.js origin. This mode is not allowed on Vercel. The PGlite schema checks can run without any Supabase/Vercel account: set `GAN_PGLITE_MODULE` to the absolute path of the local `@electric-sql/pglite` package's `dist/index.js`, then run `node supabase/tests/run-shared-workspace.mjs`. Run `node --experimental-strip-types --test gan-qa.test.mjs gan-guest.test.mjs` with Node.js 22+.

## Deliberate legacy database preview

Only after isolated tests and approval for the real database, `GAN_SHARED_WORKSPACE=legacy-preview` lets the exact protected review branch connect to the designated legacy Supabase project. It requires the exact preview origin and the narrow Edge service for guest operations. Use a separate caller credential for each project. Never enable these settings in Production or change the live root by switching a preview.

## Before any production cutover

- Check the actual preview environment and verify existing workflows with disposable accounts. Check the separate volunteer roster; no user account is required for a volunteer to be listed.
- Confirm who should approve provisioning and role changes, retention/removal of guest records, and which existing data needs a migration. No legacy passwords are migrated. Do not grant `anon` direct database writes or open up legacy tables to resolve a preview error.
- Decide rollout and rollback before changing the production root. The new schema does not import or delete existing rows, and it is not wired into the live root. A merge to the Vercel production branch must be treated as a production deployment. Do not merge this draft as a complete production cutover.
