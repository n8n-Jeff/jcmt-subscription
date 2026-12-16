import { requireUser } from "@/lib/auth";
import { safeQueryText } from "@/lib/safe-query";
import { changePasswordAction } from "./actions";

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="hero-mark">Account</div>
          <h1>Your account</h1>
          <p className="muted" style={{ margin: 0 }}>
            {user.fullName} · {user.email}
            {user.organizationName ? ` · ${user.organizationName}` : ""}
          </p>
        </div>
      </div>

      <div className="card stack" style={{ maxWidth: 480 }}>
        <h2>Change password</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Use 8 to 128 characters. Other devices are signed out.
        </p>
        {params.error ? (
          <div className="alert alert-danger">
            {safeQueryText(params.error)}
          </div>
        ) : null}
        {params.ok ? (
          <div className="alert alert-ok">Password updated.</div>
        ) : null}
        <form action={changePasswordAction} className="stack">
          <label className="field">
            Current password
            <input
              name="currentPassword"
              type="password"
              required
              autoComplete="current-password"
            />
          </label>
          <label className="field">
            New password
            <input
              name="newPassword"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
            />
          </label>
          <label className="field">
            Confirm new password
            <input
              name="confirmPassword"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
            />
          </label>
          <button className="btn btn-primary" type="submit">
            Update password
          </button>
        </form>
      </div>
    </div>
  );
}
