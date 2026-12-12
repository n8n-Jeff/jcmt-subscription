# Progress summary (local unsupervised build)

## Completed

- Next.js 15 + TypeScript + Tailwind app at `/Users/jephunneepe/Downloads/jcmt-subscription`
- Prisma multi-tenant schema (SQLite local): orgs, users, sessions, memberships, plans, subscriptions, invoices, areas, clients, collectors, loans, daily collections, **cash entries**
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

## Logins

- Tenant: `admin@demo-lending.local` / `admin123`
- Owner: `owner@jcmt-subscription.local` / `admin123`

## Run

```bash
cd /Users/jephunneepe/Downloads/jcmt-subscription
npm run db:setup   # if needed
npm run dev
```

## Live

- Hostinger (primary): https://app.jcmt.online
- Netlify (fallback): https://jcmt-subscription.netlify.app
- Marketing PHP site left alone: https://jcmt.online

## Collection (updated)

- Default sheet date is Manila today (no longer stuck on seed date)
- Status filter chips + search on the live sheet
- Collector picker (saved onto daily collection rows)
- Print view at `/app/collection/print`

## Next (when you return)

1. Put real `GCASH_NUMBER` / `GCASH_NAME` on Hostinger env (billing still shows placeholder)
2. Later version: Accounting + Bank (explicitly out of v1)
3. Optionally rotate `SESSION_SECRET` if it was ever shared in a screenshot

