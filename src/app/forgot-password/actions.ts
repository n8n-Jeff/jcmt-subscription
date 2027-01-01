"use server";

import { redirect } from "next/navigation";
import { requestPasswordReset } from "@/lib/password-reset";
import { allowAttempt } from "@/lib/rate-limit";

export async function requestPasswordResetAction(formData: FormData) {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  if (!email) {
    redirect(
      "/forgot-password?error=" + encodeURIComponent("Email is required.")
    );
  }
  if (!allowAttempt(`reset:${email}`, 5, 60 * 60 * 1000)) {
    redirect("/forgot-password?sent=1");
  }

  try {
    await requestPasswordReset(email);
  } catch (e) {
    console.error("[password-reset] request failed", e);
    redirect(
      "/forgot-password?error=" +
        encodeURIComponent("Could not start reset. Try again shortly.")
    );
  }

  redirect("/forgot-password?sent=1");
}
