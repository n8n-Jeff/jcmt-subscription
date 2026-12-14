# Progress summary (local unsupervised build)

## Completed

- Next.js 15 + TypeScript + Tailwind app at `/Users/jephunneepe/Downloads/jcmt-subscription`
- Prisma multi-tenant schema (PostgreSQL): orgs, users, sessions, memberships, plans, subscriptions, invoices, areas, clients, collectors, loans, daily collections, **cash entries**
- Auth: bcrypt passwords, cookie sessions, COO read-only, SUPER_ADMIN platform admin
- Domain formulas in `src/domain/lending.ts` + **10 Vitest tests passing**
- Thin top-bar nav (no sidebar): Home, Clients, Loans, Collection, **Cash**, KPIs, Billing, Admin
- Clients CRUD, Loans CRUD with live status
- Daily collection sheet (area + date, status buckets vs sheet date, section totals, controlled amounts, mobile card layout — **no GL**)
- Simple cash register (`/app/cash`): in/out entries per org, running balance
- Self-serve signup (`/signup`): create org + admin user + trial subscription
- GCash billing scaffold: invoices, submit reference, admin mark-paid / suspend
- Lightweight KPIs page
- Seed data + `npm run build` succeeds (`/signup`, `/app/cash` routes live)
- **Sellable polish (overnight 2026-12-12):** period-end write lock, billing/signup pricing clarity, GCash placeholder warning, `billing.test.ts` + `npm run trial:pass`

## Logins

- Tenant: `admin@demo-lending.local` / `admin123`
- Owner: `owner@jcmt-subscription.local` / `admin123`

## Run

```bash
cd /Users/jephunneepe/Downloads/jcmt-subscription
npm run db:setup   # if needed
npm run test
npm run trial:pass
npm run dev
```

## Live

- Production: https://app.jcmt.online (Hostinger Premium Node Web App — login verified)
- Marketing PHP site left alone: https://jcmt.online

## Collection (updated)

- Sidebar trio: Daily Collection, Daily Collection Entry, Collection Table
- Default sheet date is Manila today (no longer stuck on seed date)
- Status filter chips + search on the live sheet
- Collector picker (saved onto daily collection rows)
- Print view at `/app/collection/print`
- Apple-style loan calendar + due-day loans handoff

## Password reset (added)

- `/forgot-password` + `/reset-password?token=…`
- Optional `RESEND_API_KEY` email; otherwise reset link is written to Hostinger **Runtime logs**
- Emergency CLI: `npm run password:reset -- email@x.com 'NewPass123'`
- Signed-in **Account** → change password (`/app/account`)
- Platform admin can **Reactivate** suspended tenants

## Still open

1. Optional: add `RESEND_API_KEY` / `RESET_EMAIL_FROM` on Hostinger for real reset emails
2. Later version: Accounting + Bank (explicitly out of v1)

See **OVERNIGHT_LOG.md** for the prior overnight report.

**Immediate login:** seed accounts still accept `admin123` —
`owner@jcmt-subscription.local` (platform) and `admin@demo-lending.local` (tenant).
