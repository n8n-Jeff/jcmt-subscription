import { PrismaClient } from "@prisma/client";
import { seedDatabase } from "../../prisma/seed";
import { mysqlSchemaSql } from "./mysql-schema";

const globalForDb = globalThis as typeof globalThis & {
  __jcmtDbReady?: boolean;
};

function safeDetail(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("://") || message.includes("DATABASE_URL")) {
    return "the database command failed";
  }
  return message.split("\n")[0]?.slice(0, 300) || "the database command failed";
}

function statements(sql: string) {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((statement) => statement.replace(/^--.*$/gm, "").trim())
    .filter(Boolean);
}

function alreadyPresent(error: unknown) {
  const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    message.includes("already exists") ||
    message.includes("duplicate") ||
    message.includes("errno: 1050") ||
    message.includes("errno: 1061") ||
    message.includes("errno: 1826")
  );
}

const POLICY_TABLE_SQL = [
  `CREATE TABLE IF NOT EXISTS \`Policy\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`organizationId\` VARCHAR(191) NOT NULL,
    \`title\` VARCHAR(191) NOT NULL,
    \`body\` TEXT NOT NULL,
    \`category\` ENUM('LOANS_APPROVAL', 'COLLECTIONS', 'INTEREST_PENALTIES', 'PAYMENTS', 'STAFF_COLLECTORS', 'CLIENTS', 'OTHER') NOT NULL DEFAULT 'OTHER',
    \`effectiveDate\` DATETIME(3) NOT NULL,
    \`authorUserId\` VARCHAR(191) NOT NULL,
    \`authorName\` VARCHAR(191) NOT NULL,
    \`archivedAt\` DATETIME(3) NULL,
    \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updatedAt\` DATETIME(3) NOT NULL,
    INDEX \`Policy_organizationId_archivedAt_idx\`(\`organizationId\`, \`archivedAt\`),
    INDEX \`Policy_organizationId_category_idx\`(\`organizationId\`, \`category\`),
    PRIMARY KEY (\`id\`)
  ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  "ALTER TABLE `Policy` ADD CONSTRAINT `Policy_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE",
  "ALTER TABLE `Policy` ADD CONSTRAINT `Policy_authorUserId_fkey` FOREIGN KEY (`authorUserId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE",
];

async function ensurePolicyTable(prisma: PrismaClient) {
  try {
    await prisma.policy.findFirst({ select: { id: true } });
    return;
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error ? String(error.code) : "";
    if (code !== "P2021") throw error;
  }
  for (const statement of POLICY_TABLE_SQL) {
    try {
      await prisma.$executeRawUnsafe(statement);
    } catch (error) {
      if (!alreadyPresent(error)) throw error;
    }
  }
}

/**
 * Additive upgrade for databases created before the penalty / transfer-out fields.
 * Adds missing Loan columns and journal sources only; never drops or rewrites data.
 */
async function ensureLoanAdjustmentColumns(prisma: PrismaClient) {
  const columns: [string, string][] = [
    ["penalty", "ALTER TABLE `Loan` ADD COLUMN `penalty` DOUBLE NOT NULL DEFAULT 0"],
    ["transferredOut", "ALTER TABLE `Loan` ADD COLUMN `transferredOut` BOOLEAN NOT NULL DEFAULT false"],
    ["transferOutAmount", "ALTER TABLE `Loan` ADD COLUMN `transferOutAmount` DOUBLE NOT NULL DEFAULT 0"],
    ["transferOutDate", "ALTER TABLE `Loan` ADD COLUMN `transferOutDate` DATETIME(3) NULL"],
  ];
  const present = await prisma.$queryRawUnsafe<{ COLUMN_NAME: string }[]>(
    "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Loan'"
  );
  const have = new Set(present.map((row) => row.COLUMN_NAME));
  for (const [name, sql] of columns) {
    if (have.has(name)) continue;
    try {
      await prisma.$executeRawUnsafe(sql);
    } catch (error) {
      if (!alreadyPresent(error)) throw error;
    }
  }
  const source = await prisma.$queryRawUnsafe<{ COLUMN_TYPE: string }[]>(
    "SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'JournalEntry' AND COLUMN_NAME = 'source'"
  );
  const type = source[0]?.COLUMN_TYPE ?? "";
  if (type && !type.includes("'LOAN_TRANSFER_OUT'")) {
    await prisma.$executeRawUnsafe(
      "ALTER TABLE `JournalEntry` MODIFY `source` ENUM('LOAN_RELEASE', 'COLLECTION', 'CASH', 'BILL', 'BILL_PAYMENT', 'MANUAL', 'OPENING', 'EARNED_RESIDUAL', 'LOAN_PENALTY', 'LOAN_TRANSFER_OUT') NOT NULL"
    );
  }
}

async function tablesReady(prisma: PrismaClient) {
  try {
    await prisma.user.findFirst({ select: { id: true } });
    return true;
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error ? String(error.code) : "";
    if (code === "P2021") return false;
    throw error;
  }
}

export async function ensureDatabase() {
  if (globalForDb.__jcmtDbReady || process.env.NEXT_PHASE === "phase-production-build") return;
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is not set, so the database was not prepared.");
    return;
  }

  const prisma = new PrismaClient();
  try {
    if (!(await tablesReady(prisma))) {
      console.log("Creating database tables.");
      for (const statement of statements(mysqlSchemaSql)) {
        try {
          await prisma.$executeRawUnsafe(statement);
        } catch (error) {
          if (!alreadyPresent(error)) throw error;
        }
      }
    } else {
      await ensurePolicyTable(prisma);
    }
    await ensureLoanAdjustmentColumns(prisma);
    await seedDatabase();
    globalForDb.__jcmtDbReady = true;
  } catch (error) {
    console.error(`Database setup failed: ${safeDetail(error)}`);
  } finally {
    await prisma.$disconnect();
  }
}
