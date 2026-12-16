import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { safeQueryText } from "@/lib/safe-query";
import { resetPasswordAction } from "./actions";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string; ok?: string }>;
}) {
  const user = await getSessionUser();
  if (user) redirect(user.isSuperAdmin ? "/admin" : "/app");
  const params = await searchParams;
  const token = params.token?.trim() || "";

  return (
    <div className="login-page">
      <div className="card login-card stack">
        <div className="hero-mark">Lending Subscription</div>
        <h1>Set a new password</h1>
        <p className="muted">Choose a new password (at least 8 characters).</p>
        {params.error ? (
          <div className="alert alert-danger">
            {safeQueryText(params.error)}
          </div>
        ) : null}
        {params.ok ? (
          <div className="alert alert-ok">
            Password updated. You can{" "}
            <Link href="/login">sign in</Link> now.
          </div>
        ) : (
          <form action={resetPasswordAction} className="stack">
            <input type="hidden" name="token" value={token} />
            {!token ? (
              <div className="alert alert-danger">
                Missing reset token. Use the link from your email or Runtime
                logs.
              </div>
            ) : null}
            <label className="field">
              New password
              <input
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
              />
            </label>
            <label className="field">
              Confirm password
              <input
                name="confirm"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
              />
            </label>
            <button
              className="btn btn-primary"
              type="submit"
              disabled={!token}
            >
              Update password
            </button>
          </form>
        )}
        <p className="muted" style={{ fontSize: "0.85rem" }}>
          <Link href="/login">Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}
