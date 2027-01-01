"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import {
  createSession,
  hashPassword,
  passwordLengthOk,
  requireUser,
  verifyPassword,
} from "@/lib/auth";

export async function changePasswordAction(formData: FormData) {
  const user = await requireUser();
  const currentPassword = String(formData.get("currentPassword") || "");
  const newPassword = String(formData.get("newPassword") || "");
  const confirmPassword = String(formData.get("confirmPassword") || "");

  if (!passwordLengthOk(newPassword)) {
    redirect(
      "/app/account?error=" +
        encodeURIComponent("New password must be 8 to 128 characters.")
    );
  }
  if (newPassword !== confirmPassword) {
    redirect(
      "/app/account?error=" + encodeURIComponent("New passwords do not match.")
    );
  }

  const row = await prisma.user.findUnique({ where: { id: user.id } });
  if (!row || !(await verifyPassword(currentPassword, row.passwordHash))) {
    redirect(
      "/app/account?error=" +
        encodeURIComponent("Current password is incorrect.")
    );
  }

  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    }),
    prisma.session.deleteMany({ where: { userId: user.id } }),
    prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    }),
  ]);
  await createSession(user.id);

  redirect("/app/account?ok=1");
}
