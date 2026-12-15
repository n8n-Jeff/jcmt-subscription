import { createHash, randomBytes } from "crypto";
import { prisma } from "./prisma";

const RESET_HOURS = 1;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function appBaseUrl() {
  return (
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://app.jcmt.online"
  ).replace(/\/$/, "");
}

export async function requestPasswordReset(emailRaw: string): Promise<void> {
  const email = emailRaw.trim().toLowerCase();
  if (!email) return;

  const user = await prisma.user.findUnique({ where: { email } });
  // Always no-op for unknown emails (no enumeration).
  if (!user) return;

  await prisma.passwordResetToken.updateMany({
    where: { userId: user.id, usedAt: null },
    data: { usedAt: new Date() },
  });

  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + RESET_HOURS);

  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt,
    },
  });

  const resetUrl = `${appBaseUrl()}/reset-password?token=${token}`;
  await deliverResetLink({ email: user.email, resetUrl, expiresAt });
}

async function deliverResetLink(opts: {
  email: string;
  resetUrl: string;
  expiresAt: Date;
}) {
  const from =
    process.env.RESET_EMAIL_FROM ||
    process.env.EMAIL_FROM ||
    "noreply@jcmt.online";
  const resendKey = process.env.RESEND_API_KEY;

  if (resendKey) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: opts.email,
        subject: "Reset your Lending Subscription password",
        text: `Reset your password (expires ${opts.expiresAt.toISOString()}):\n\n${opts.resetUrl}\n\nIf you did not request this, ignore this email.`,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(
        `[password-reset] Resend failed ${res.status}: ${body.slice(0, 300)}`
      );
      // Fall through to runtime log so Hostinger ops can still recover.
    } else {
      console.info(`[password-reset] email sent to ${opts.email}`);
      return;
    }
  }

  // No mailer configured (current Hostinger setup): log for Runtime logs.
  console.info(
    `[password-reset] No RESEND_API_KEY — reset link for ${opts.email} (expires ${opts.expiresAt.toISOString()}):\n${opts.resetUrl}`
  );
}

export async function resetPasswordWithToken(
  tokenRaw: string,
  newPassword: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const token = tokenRaw.trim();
  if (!token) return { ok: false, error: "Missing reset token." };
  if (newPassword.length < 8) {
    return { ok: false, error: "Password must be at least 8 characters." };
  }

  const row = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
  });
  if (!row || row.usedAt || row.expiresAt < new Date()) {
    return { ok: false, error: "Reset link is invalid or expired." };
  }

  const { hashPassword } = await import("./auth");
  const passwordHash = await hashPassword(newPassword);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: row.userId },
      data: { passwordHash },
    }),
    prisma.passwordResetToken.update({
      where: { id: row.id },
      data: { usedAt: new Date() },
    }),
    prisma.session.deleteMany({ where: { userId: row.userId } }),
  ]);

  return { ok: true };
}
