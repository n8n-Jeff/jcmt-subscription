/**
 * Emergency password reset via DATABASE_URL (no email).
 *
 * Usage:
 *   npx tsx scripts/reset-password.ts user@example.com 'NewPassword123'
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const email = (process.argv[2] || "").trim().toLowerCase();
const password = process.argv[3] || "";

async function main() {
  if (!email || password.length < 8) {
    console.error(
      "Usage: npx tsx scripts/reset-password.ts <email> <new-password-8+>"
    );
    process.exit(2);
  }

  const prisma = new PrismaClient();
  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      console.error(`No user with email ${email}`);
      process.exit(4);
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
      prisma.session.deleteMany({ where: { userId: user.id } }),
      prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
    ]);

    console.log(
      JSON.stringify({ ok: true, email, sessionsCleared: true }, null, 2)
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
