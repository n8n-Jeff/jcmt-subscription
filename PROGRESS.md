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

## Next (when you return)

1. Postgres for production (Neon/Supabase) + migrate off SQLite
2. Collection print view / collector filters polish
3. Later version: Accounting + Bank (explicitly out of v1)
4. Push GitHub repo as 4th project
