"use server";

import { redirect } from "next/navigation";
import { requestPasswordReset } from "@/lib/password-reset";

export async function requestPasswordResetAction(formData: FormData) {
  const email = String(formData.get("email") || "").trim();
  if (!email) {
    redirect(
      "/forgot-password?error=" + encodeURIComponent("Email is required.")
    );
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
