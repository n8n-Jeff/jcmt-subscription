import { PrismaClient, PlanCode, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { computeLoanFigures } from "../src/domain/lending";
import { syncOrganizationBooks } from "../src/lib/books";

const prisma = new PrismaClient();

async function runSeed() {
  const existingUsers = await prisma.user.count();
  if (existingUsers > 0 && process.env.SEED_FORCE !== "1") {
    console.log("Database already has users. Seed skipped.");
    return;
  }

  const starter = await prisma.plan.upsert({
    where: { code: PlanCode.STARTER },
    update: {},
    create: {
      code: PlanCode.STARTER,
      name: "Starter",
      monthlyPricePhp: 2499,
      setupFeePhp: 15000,
      maxAreas: 2,
      maxUsers: 5,
    },
  });

  await prisma.plan.upsert({
    where: { code: PlanCode.GROWTH },
    update: {},
    create: {
      code: PlanCode.GROWTH,
      name: "Growth",
      monthlyPricePhp: 4999,
      setupFeePhp: 25000,
      maxAreas: 10,
      maxUsers: 25,
    },
  });

  const passwordHash = await bcrypt.hash("admin123", 10);

  const superAdmin = await prisma.user.upsert({
    where: { email: "owner@jcmt-subscription.local" },
    update: { passwordHash, isSuperAdmin: true, role: UserRole.SUPER_ADMIN },
    create: {
      email: "owner@jcmt-subscription.local",
      fullName: "Platform Owner",
      passwordHash,
      role: UserRole.SUPER_ADMIN,
      isSuperAdmin: true,
    },
  });

  const org = await prisma.organization.upsert({
    where: { slug: "demo-lending" },
    update: { setupComplete: true },
    create: {
      name: "Demo Lending Co.",
      slug: "demo-lending",
      setupComplete: true,
    },
  });

  const tenantAdmin = await prisma.user.upsert({
    where: { email: "admin@demo-lending.local" },
    update: { passwordHash },
    create: {
      email: "admin@demo-lending.local",
      fullName: "Demo Admin",
      passwordHash,
      role: UserRole.ADMIN,
    },
  });

  await prisma.membership.upsert({
    where: {
      organizationId_userId: {
        organizationId: org.id,
        userId: tenantAdmin.id,
      },
    },
    update: { role: UserRole.ADMIN },
    create: {
      organizationId: org.id,
      userId: tenantAdmin.id,
      role: UserRole.ADMIN,
    },
  });

  const periodStart = new Date();
  const periodEnd = new Date();
  periodEnd.setMonth(periodEnd.getMonth() + 1);

  await prisma.subscription.upsert({
    where: { organizationId: org.id },
    update: {
      status: "ACTIVE",
      planId: starter.id,
      currentPeriodStart: periodStart,
      currentPeriodEnd: periodEnd,
    },
    create: {
      organizationId: org.id,
      planId: starter.id,
      status: "ACTIVE",
      currentPeriodStart: periodStart,
      currentPeriodEnd: periodEnd,
    },
  });

  const setupExists = await prisma.invoice.findFirst({
    where: { organizationId: org.id, kind: "SETUP_FEE" },
  });
  if (!setupExists) {
    await prisma.invoice.create({
      data: {
        organizationId: org.id,
        kind: "SETUP_FEE",
        status: "PAID",
        amountPhp: starter.setupFeePhp,
        description: `${starter.name} setup fee`,
        paidAt: new Date(),
        gcashReference: "SEED-SETUP-PAID",
      },
    });
  }

  const areas = ["AREA 1", "AREA 2", "AREA 3"];
  const areaRecords = [];
  for (const name of areas) {
    const area = await prisma.area.upsert({
      where: { organizationId_name: { organizationId: org.id, name } },
      update: {},
      create: { organizationId: org.id, name },
    });
    areaRecords.push(area);
  }

  const collector = await prisma.collector.upsert({
    where: { organizationId_name: { organizationId: org.id, name: "Rey Niel Pinote" } },
    update: { areaId: areaRecords[2].id },
    create: {
      organizationId: org.id,
      name: "Rey Niel Pinote",
      areaId: areaRecords[2].id,
    },
  });

  const clients = [
    { name: "MUIT, LILIA REGENCIA", area: areaRecords[2], jcmtNo: "JCMT-AREA3-143", principal: 13000, due: "2025-12-22", loanDate: "2025-10-22", paid: 0 },
    { name: "BIHASA, LALENE GRACE YBANEZ", area: areaRecords[2], jcmtNo: "JCMT-AREA3-142", principal: 7000, due: "2026-01-06", loanDate: "2025-11-06", paid: 0 },
    { name: "MARCOJOS, ROSE RIO SARITA", area: areaRecords[0], jcmtNo: "JCMT-AREA1-233", principal: 2900, due: "2026-01-03", loanDate: "2025-11-03", paid: 0 },
    { name: "YURONG, PREZA TUBIL", area: areaRecords[2], jcmtNo: "JCMT-AREA3-084", principal: 5000, due: "2025-09-28", loanDate: "2025-07-28", paid: 1000 },
  ];

  for (const c of clients) {
    const client = await prisma.client.upsert({
      where: { id: `${org.id}-${c.jcmtNo}` },
      update: { name: c.name, areaId: c.area.id },
      create: {
        id: `${org.id}-${c.jcmtNo}`,
        organizationId: org.id,
        areaId: c.area.id,
        name: c.name,
      },
    });

    const figs = computeLoanFigures({
      principal: c.principal,
      termMonths: 2,
      interestRate: 0.1,
      totalPayment: c.paid,
      dueDate: c.due,
      referenceDate: "2025-11-06",
    });

    await prisma.loan.upsert({
      where: {
        organizationId_jcmtNo: { organizationId: org.id, jcmtNo: c.jcmtNo },
      },
      update: {
        balance: figs.balance,
        totalReceivable: figs.totalReceivable,
        dailyPayment: figs.dailyPayment,
        interestAmount: figs.interestAmount,
        totalPayment: figs.totalPayment,
        statusStored: figs.status.toLowerCase(),
      },
      create: {
        organizationId: org.id,
        clientId: client.id,
        areaId: c.area.id,
        jcmtNo: c.jcmtNo,
        loanDate: new Date(c.loanDate),
        dueDate: new Date(c.due),
        principal: c.principal,
        interestRate: 0.1,
        termMonths: 2,
        interestAmount: figs.interestAmount,
        totalReceivable: figs.totalReceivable,
        dailyPayment: figs.dailyPayment,
        totalPayment: figs.totalPayment,
        balance: figs.balance,
        statusStored: figs.status.toLowerCase(),
      },
    });
  }

  // Sample collection on 2025-11-06 for sheet demo
  const loanYurong = await prisma.loan.findUnique({
    where: {
      organizationId_jcmtNo: { organizationId: org.id, jcmtNo: "JCMT-AREA3-084" },
    },
  });
  if (loanYurong) {
    const existing = await prisma.dailyCollection.findFirst({
      where: {
        organizationId: org.id,
        loanId: loanYurong.id,
        collectionDate: new Date("2025-11-06"),
      },
    });
    if (!existing) {
      await prisma.dailyCollection.create({
        data: {
          organizationId: org.id,
          loanId: loanYurong.id,
          areaId: areaRecords[2].id,
          collectionDate: new Date("2025-11-06"),
          amount: 600,
        },
      });
    }
  }

  await syncOrganizationBooks(org.id);

  console.log("Seed complete");
  console.log("Super admin: owner@jcmt-subscription.local / admin123");
  console.log("Tenant admin: admin@demo-lending.local / admin123");
  console.log("Collector seed:", collector.name);
  console.log("Platform owner id:", superAdmin.id);
}

export async function seedDatabase() {
  try {
    await runSeed();
  } finally {
    await prisma.$disconnect();
  }
}

const invokedDirectly =
  process.argv[1]?.includes("seed.ts") || process.argv[1]?.includes("seed.js");

if (invokedDirectly) {
  seedDatabase()
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
