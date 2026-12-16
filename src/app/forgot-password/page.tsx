import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { safeQueryText } from "@/lib/safe-query";
import { requestPasswordResetAction } from "./actions";

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string }>;
}) {
  const user = await getSessionUser();
  if (user) redirect(user.isSuperAdmin ? "/admin" : "/app");
  const params = await searchParams;

  return (
    <div className="login-page">
      <div className="card login-card stack">
        <div className="hero-mark">Lending Subscription</div>
        <h1>Forgot password</h1>
        <p className="muted">
          Enter your account email. If it exists, we send a reset link (or log
          it to Hostinger Runtime logs when email is not configured).
        </p>
        {params.error ? (
          <div className="alert alert-danger">
            {safeQueryText(params.error)}
          </div>
        ) : null}
        {params.sent ? (
          <div className="alert alert-ok">
            If that email is registered, a reset link is on the way. Check your
            inbox, or Hostinger → Runtime logs if email is not set up yet. The
            link expires in 1 hour.
          </div>
        ) : null}
        <form action={requestPasswordResetAction} className="stack">
          <label className="field">
            Email
            <input name="email" type="email" required autoComplete="username" />
          </label>
          <button className="btn btn-primary" type="submit">
            Send reset link
          </button>
        </form>
        <p className="muted" style={{ fontSize: "0.85rem" }}>
          <Link href="/login">Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}
