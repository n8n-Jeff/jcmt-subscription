"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import {
  hashPassword,
  requireUser,
  verifyPassword,
} from "@/lib/auth";

export async function changePasswordAction(formData: FormData) {
  const user = await requireUser();
  const currentPassword = String(formData.get("currentPassword") || "");
  const newPassword = String(formData.get("newPassword") || "");
  const confirmPassword = String(formData.get("confirmPassword") || "");

  if (newPassword.length < 8) {
    redirect(
      "/app/account?error=" +
        encodeURIComponent("New password must be at least 8 characters.")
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
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash },
  });

  redirect("/app/account?ok=1");
}
