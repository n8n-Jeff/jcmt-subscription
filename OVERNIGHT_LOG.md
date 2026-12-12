# Overnight log — sellable polish (2026-12-12 / 2026-12-13)

## Goal

Finish go-to-market polish for JCMT Subscription so tenants can subscribe and unpaid / expired orgs stay write-locked. No changes to lending math/formulas.

## Completed

1. **GCash credential hunt** — Searched workspace `.env`, `.env.example`, README/PROGRESS, agent stores, Desktop/Downloads for a real `GCASH_NUMBER` / merchant name. **None found** (only placeholder `09XXXXXXXXX`).
2. **Billing lockout harden** — `subscriptionAllowsWrites` now also locks when `currentPeriodEnd` is in the past (expired TRIAL/ACTIVE). UI shows `effectiveStatus` (expired → PAST_DUE) on home, collection, and billing.
3. **Pricing visibility** — Signup states Starter trial pricing; Billing shows setup/monthly amounts, period end, write lock state, and a clear alert when GCash is still placeholder.
4. **Automated checks** — Added `src/lib/billing.test.ts` (5 tests). Full suite: **15/15 passing**. Added `npm run trial:pass` (pure lockout + pricing simulation).
5. **Live site probe** — `https://app.jcmt.online/login` and `/signup` return **200** on Hostinger (`platform: hostinger`). Login page reachable (Jephunne confirmed earlier).
6. **Plan limits** — Confirmed Starter/Growth prices in seed (₱2,499 / ₱15,000 and ₱4,999 / ₱25,000). `maxAreas` already enforced on setup create-area.

## Blocked on user (do not guess)

Supply these to Hostinger Web App env (then redeploy / restart), then remove the billing placeholder alert:

| Env var | What to put |
| --- | --- |
| `GCASH_NUMBER` | Real GCash mobile (e.g. `09xxxxxxxxx`) that receives setup/monthly payments |
| `GCASH_NAME` | Account name shown on GCash (what tenants should send to) |

Optional: rotate `SESSION_SECRET` on Hostinger if it was ever exposed in a screenshot.

## Not done / limits

- **Did not set Hostinger GCash env** — no real number available; stopped at gate rather than inventing one.
- **Full DB trial pass against Prisma Postgres** — `db.prisma.io:5432` unreachable from this machine overnight; pure `trial:pass` + unit tests cover lockout logic. Re-run with `TRIAL_PASS_DB=1 npm run trial:pass` when DB is reachable.
- **Remote Netlify site** — may still exist at `jcmt-subscription.netlify.app`; delete in Netlify UI if desired (local Netlify fallback already removed earlier).
- **Lending formulas** — untouched (`src/domain/lending.ts` + tests unchanged aside from suite still green).

## End state of https://app.jcmt.online

- Hostinger Premium Node Web App, Next.js, login verified working.
- Until this overnight branch/commit is pushed and Hostinger redeploys, production still has the **previous** lockout (status-only, no period-end check) and **placeholder GCash** on Billing.
- After push + Hostinger auto-deploy: period-end lock + placeholder warning ship; GCash remains placeholder until user sets env vars above.

## Pricing (product)

| Plan | Setup | Monthly | Limits |
| --- | --- | --- | --- |
| Starter | ₱15,000 | ₱2,499 | 2 areas / 5 users |
| Growth | ₱25,000 | ₱4,999 | 10 areas / 25 users |

Trial: 14 days on Starter at signup; setup invoice created as DUE.
