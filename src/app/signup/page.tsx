import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { safeQueryText } from "@/lib/safe-query";
import { signupAction } from "./actions";

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await getSessionUser();
  if (user) redirect(user.isSuperAdmin ? "/admin" : "/app");
  const params = await searchParams;

  return (
    <div className="login-page">
      <div className="card login-card stack" style={{ width: "min(520px, 100%)" }}>
        <div className="hero-mark">Lending Subscription</div>
        <h1>Create your lending workspace</h1>
        <p className="muted">
          Self-serve pilot signup. Starts on <strong>Starter</strong> with a
          14-day trial (setup ₱15,000 · monthly ₱2,499 · 2 areas / 5 users). Pay
          the setup fee via GCash from Billing after login. Unpaid / expired
          tenants are write-locked.
        </p>
        {params.error ? (
          <div className="alert alert-danger">{safeQueryText(params.error)}</div>
        ) : null}
        <form action={signupAction} className="stack">
          <label className="field">
            Business name
            <input name="orgName" required placeholder="Demo Lending Co." />
          </label>
          <label className="field">
            Workspace slug
            <input name="slug" required placeholder="demo-lending" />
          </label>
          <label className="field">
            Your full name
            <input name="fullName" required />
          </label>
          <label className="field">
            Email
            <input name="email" type="email" required />
          </label>
          <label className="field">
            Password
            <input name="password" type="password" required minLength={8} />
          </label>
          <button className="btn btn-primary" type="submit">
            Create workspace
          </button>
        </form>
        <p className="muted">
          Already have an account? <Link href="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
