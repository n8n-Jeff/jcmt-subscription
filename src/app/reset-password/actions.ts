"use server";

import { redirect } from "next/navigation";
import { resetPasswordWithToken } from "@/lib/password-reset";

export async function resetPasswordAction(formData: FormData) {
  const token = String(formData.get("token") || "").trim();
  const password = String(formData.get("password") || "");
  const confirm = String(formData.get("confirm") || "");

  if (!token) {
    redirect(
      "/reset-password?error=" + encodeURIComponent("Missing reset token.")
    );
  }
  if (password !== confirm) {
    redirect(
      `/reset-password?token=${encodeURIComponent(token)}&error=` +
        encodeURIComponent("Passwords do not match.")
    );
  }

  const result = await resetPasswordWithToken(token, password);
  if (!result.ok) {
    redirect(
      `/reset-password?token=${encodeURIComponent(token)}&error=` +
        encodeURIComponent(result.error)
    );
  }

  redirect("/reset-password?ok=1");
}
