/**
 * Legacy top nav — authenticated pages now use AppShell.
 * Kept for any print/edge surfaces that still import it.
 */
import Link from "next/link";
import type { SessionUser } from "@/lib/auth";

function roleLabel(user: SessionUser): string {
  if (user.isSuperAdmin) return "SUPER_ADMIN";
  return user.membershipRole ?? user.role;
}

export function TopNav({ user }: { user: SessionUser }) {
  const role = roleLabel(user);
  return (
    <header className="topnav">
      <div className="topnav-brand">
        <Link href="/app">Lending Subscription</Link>
        {user.organizationName ? (
          <span className="topnav-org">{user.organizationName}</span>
        ) : null}
      </div>
      <nav className="topnav-links">
        <Link href="/app">Home</Link>
        <Link href="/app/clients">Clients</Link>
        <Link href="/app/loans">Loans</Link>
        <Link href="/app/collection">Collection</Link>
        <Link href="/app/cash">Cash</Link>
        <Link href="/app/charts">KPIs</Link>
        <Link href="/app/billing">Billing</Link>
        <Link href="/app/setup">Setup</Link>
        {user.isSuperAdmin ? <Link href="/admin">Admin</Link> : null}
      </nav>
      <div className="topnav-user">
        <span>
          {user.fullName} · {role}
        </span>
        <Link href="/app/account">Account</Link>
        <form action="/api/auth/logout" method="post">
          <button type="submit" className="btn btn-ghost">
            Log out
          </button>
        </form>
      </div>
    </header>
  );
}
