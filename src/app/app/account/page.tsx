import { requireUser } from "@/lib/auth";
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
          Use at least 8 characters. Other sessions stay signed in until they
          expire unless you log out everywhere later.
        </p>
        {params.error ? (
          <div className="alert alert-danger">
            {decodeURIComponent(params.error)}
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
