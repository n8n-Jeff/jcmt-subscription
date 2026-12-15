import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const databaseDown = (params.error || "").toLowerCase().includes("database");
  if (!databaseDown) {
    const user = await getSessionUser();
    if (user) redirect(user.isSuperAdmin ? "/admin" : "/app");
  }
  const showDemoHints = process.env.SHOW_DEMO_LOGIN === "1";

  return (
    <div className="login-page">
      <div className="card login-card stack">
        <div className="hero-mark">Lending Subscription</div>
        <h1>Sign in</h1>
        <p className="muted">
          Multi-tenant lending operations for your collection teams.
        </p>
        {params.error ? <div className="alert alert-danger">{params.error}</div> : null}
        <form action="/api/auth/login" method="post" className="stack">
          <label className="field">
            Email
            <input
              name="email"
              type="email"
              required
              autoComplete="username"
              defaultValue={showDemoHints ? "admin@demo-lending.local" : undefined}
            />
          </label>
          <label className="field">
            Password
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
              defaultValue={showDemoHints ? "admin123" : undefined}
            />
          </label>
          <button className="btn btn-primary" type="submit">
            Continue
          </button>
        </form>
        <p className="muted" style={{ fontSize: "0.85rem", margin: 0 }}>
          <a href="/forgot-password" style={{ color: "var(--primary-teal)", fontWeight: 650 }}>
            Forgot password?
          </a>
        </p>
        {showDemoHints ? (
          <p className="muted" style={{ fontSize: "0.85rem" }}>
            Demo: admin@demo-lending.local / admin123
          </p>
        ) : null}
        <p className="muted" style={{ fontSize: "0.85rem" }}>
          New lending shop? <a href="/signup">Create a workspace</a>
        </p>
      </div>
    </div>
  );
}
