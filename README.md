# Lending Subscription (v1)

Multi-tenant lending ops SaaS rebuilt from the local JCMT backup formulas, with a new UI.

## Scope (v1)

- Multi-tenant orgs, memberships, roles (`ADMIN`, `CEO`, `CFO`, `COO` read-only, `EMPLOYEE`, platform `SUPER_ADMIN`)
- Centralized loan formulas + Vitest coverage
- Clients CRUD, Loans CRUD, Daily collection sheet (save updates loan totals only)
- Thin top-bar navigation (no full sidebar)
- GCash billing with manual admin confirmation
- Lightweight KPIs page
- Workspace Policies with voice capture and free AI categorization

**Deferred:** Accounting / GL, Bank, full sidebar, messenger/AI, liquidation suite

## Stack

- Next.js 15 (App Router) + TypeScript + Tailwind
- Prisma + **PostgreSQL** (Prisma Postgres / Neon / Supabase)
- Cookie sessions + bcrypt passwords

## Quick start

```bash
cd /Users/jephunneepe/Downloads/jcmt-subscription
npm install
npm run db:setup
npm run test
npm run dev
```

Open http://localhost:3000/login

### Seed logins

| Role | Email | Password |
|------|-------|----------|
| Tenant admin | `admin@demo-lending.local` | `admin123` |
| Platform owner | `owner@jcmt-subscription.local` | `admin123` |

## Formula notes

Ported from `jcmt-backup-20261211`:

- `dueDayDiff` — calendar day gap (YMD / Asia/Manila today)
- `getLoanStatus` — CANCELLED / FULLY PAID / DUE TODAY / FOR DUE / ACTIVE / PAST DUE / OVER DUE
- `interestAmount = principal × term × rate`
- `totalReceivable = principal + interest + additionalInterest`
- `dailyPayment = totalReceivable / (term × 30)`
- `balance = receivable − payments + shortOver`

## Live

- Production (Hostinger): https://app.jcmt.online

## Env

See `.env.example`:

- `DATABASE_URL`
- `SESSION_SECRET`
- `APP_URL` (Hostinger / reverse proxies)
- `GCASH_NUMBER` / `GCASH_NAME`
- `GEMINI_API_KEY` (optional, free Google AI Studio key for Policies categorization)
- `GEMINI_MODEL` (optional, default `gemini-3.5-flash-lite`)
