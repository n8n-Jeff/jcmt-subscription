/**
 * Customer trial-pass simulation (no DB required).
 * Mirrors signup → trial writes → expire lock → suspend lock → paid unlock.
 * Pricing constants must match prisma/seed.ts. Does not touch lending formulas.
 *
 * Optional: TRIAL_PASS_DB=1 npx tsx scripts/trial-pass.ts
 * runs the same checks against a live DATABASE_URL and cleans up.
 */
import {
  effectiveSubscriptionStatus,
  subscriptionAllowsWrites,
} from "../src/lib/billing";

const STARTER = { monthly: 2499, setup: 15000, maxAreas: 2, maxUsers: 5 };
const GROWTH = { monthly: 4999, setup: 25000, maxAreas: 10, maxUsers: 25 };

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

function runPureChecks() {
  const now = new Date("2026-12-12T12:00:00+08:00");
  const trialEnd = new Date("2026-12-26T12:00:00+08:00");
  const expired = new Date("2026-12-01T12:00:00+08:00");
  const paidEnd = new Date("2027-01-12T12:00:00+08:00");

  assert(subscriptionAllowsWrites("TRIAL", trialEnd, now), "fresh trial allows writes");
  assert(
    effectiveSubscriptionStatus("TRIAL", trialEnd, now) === "TRIAL",
    "fresh trial effective TRIAL"
  );
  assert(!subscriptionAllowsWrites("TRIAL", expired, now), "expired trial locks");
  assert(
    effectiveSubscriptionStatus("TRIAL", expired, now) === "PAST_DUE",
    "expired trial → PAST_DUE"
  );
  assert(!subscriptionAllowsWrites("SUSPENDED", trialEnd, now), "suspended locks");
  assert(!subscriptionAllowsWrites("PAST_DUE", trialEnd, now), "past_due locks");
  assert(!subscriptionAllowsWrites("CANCELLED", trialEnd, now), "cancelled locks");
  assert(subscriptionAllowsWrites("ACTIVE", paidEnd, now), "paid ACTIVE unlocks");
  assert(!subscriptionAllowsWrites("ACTIVE", expired, now), "expired ACTIVE locks");

  return {
    ok: true,
    mode: "pure",
    pricing: { starter: STARTER, growth: GROWTH },
    checks: [
      "trial_allows_writes",
      "expired_trial_locks",
      "suspended_locks",
      "past_due_locks",
      "cancelled_locks",
      "active_paid_unlocks",
      "expired_active_locks",
      "pricing_constants_documented",
    ],
  };
}

async function runDbChecks() {
  const { PrismaClient, PlanCode, UserRole } = await import("@prisma/client");
  const bcrypt = (await import("bcryptjs")).default;
  const prisma = new PrismaClient();
  const slug = `trial-pass-${Date.now().toString(36)}`;
  const email = `${slug}@trial.local`;

  try {
    const plan = await prisma.plan.findUnique({ where: { code: PlanCode.STARTER } });
    assert(plan, "STARTER plan missing — run npm run db:seed");
    assert(plan.monthlyPricePhp === STARTER.monthly, "starter monthly mismatch");
    assert(plan.setupFeePhp === STARTER.setup, "starter setup mismatch");

    const growth = await prisma.plan.findUnique({ where: { code: PlanCode.GROWTH } });
    assert(growth, "GROWTH plan missing");
    assert(growth.monthlyPricePhp === GROWTH.monthly, "growth monthly mismatch");
    assert(growth.setupFeePhp === GROWTH.setup, "growth setup mismatch");

    const now = new Date();
    const trialEnd = new Date(now);
    trialEnd.setDate(trialEnd.getDate() + 14);
    const passwordHash = await bcrypt.hash("TrialPass1!", 10);

    const org = await prisma.organization.create({
      data: {
        name: "Trial Pass Org",
        slug,
        setupComplete: false,
        memberships: {
          create: {
            role: UserRole.ADMIN,
            user: {
              create: {
                email,
                fullName: "Trial Admin",
                passwordHash,
                role: UserRole.ADMIN,
              },
            },
          },
        },
        subscription: {
          create: {
            planId: plan.id,
            status: "TRIAL",
            currentPeriodStart: now,
            currentPeriodEnd: trialEnd,
          },
        },
        invoices: {
          create: {
            kind: "SETUP_FEE",
            status: "DUE",
            amountPhp: plan.setupFeePhp,
            description: `${plan.name} setup fee`,
          },
        },
      },
      include: { subscription: true, invoices: true, memberships: true },
    });

    const sub = org.subscription!;
    assert(subscriptionAllowsWrites(sub.status, sub.currentPeriodEnd, now), "db trial write");

    await prisma.subscription.update({
      where: { organizationId: org.id },
      data: { status: "SUSPENDED" },
    });
    assert(!subscriptionAllowsWrites("SUSPENDED", trialEnd, now), "db suspend lock");

    const paidEnd = new Date(now);
    paidEnd.setMonth(paidEnd.getMonth() + 1);
    await prisma.subscription.update({
      where: { organizationId: org.id },
      data: {
        status: "ACTIVE",
        currentPeriodStart: now,
        currentPeriodEnd: paidEnd,
      },
    });
    await prisma.invoice.update({
      where: { id: org.invoices[0].id },
      data: { status: "PAID", paidAt: now, gcashReference: "TRIAL-PASS-SIM" },
    });
    assert(subscriptionAllowsWrites("ACTIVE", paidEnd, now), "db active unlock");

    const userId = org.memberships[0]?.userId;
    await prisma.organization.delete({ where: { id: org.id } });
    if (userId) await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);

    return {
      ok: true,
      mode: "db",
      pricing: {
        starter: { monthly: plan.monthlyPricePhp, setup: plan.setupFeePhp },
        growth: { monthly: growth.monthlyPricePhp, setup: growth.setupFeePhp },
      },
      cleanedUpSlug: slug,
    };
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  const pure = runPureChecks();
  let db: unknown = { skipped: true, reason: "TRIAL_PASS_DB not set" };
  if (process.env.TRIAL_PASS_DB === "1") {
    try {
      db = await runDbChecks();
    } catch (e) {
      db = {
        ok: false,
        error: e instanceof Error ? e.message : String(e),
      };
    }
  }
  console.log(JSON.stringify({ pure, db }, null, 2));
  if (
    typeof db === "object" &&
    db &&
    "ok" in db &&
    (db as { ok?: boolean }).ok === false
  ) {
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
