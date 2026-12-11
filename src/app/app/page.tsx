import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getOrgBillingGate } from "@/lib/billing";
import { manilaTodayYmd } from "@/domain/lending";

export default async function AppHomePage() {
  const user = await requireUser();
  const orgId = user.organizationId;
  if (!orgId) {
    return (
      <div className="card">
        <h1>No organization</h1>
        <p className="muted">Ask the platform owner to attach you to a tenant.</p>
      </div>
    );
  }

  const [clients, loans, collections, gate] = await Promise.all([
    prisma.client.count({ where: { organizationId: orgId } }),
    prisma.loan.count({ where: { organizationId: orgId } }),
    prisma.dailyCollection.count({ where: { organizationId: orgId } }),
    getOrgBillingGate(orgId),
  ]);

  return (
    <div className="stack">
      <div>
        <div className="hero-mark">Workspace</div>
        <h1>Welcome, {user.fullName}</h1>
        <p className="muted">
          Manila date {manilaTodayYmd()}. Thin top-bar nav — Clients, Loans,
          Collection, Billing.
        </p>
      </div>

      {!gate.canWrite ? (
        <div className="alert alert-danger">
          Subscription status: {gate.status ?? "none"}. Collection posting is
          locked until billing is active.
        </div>
      ) : (
        <div className="alert alert-ok">
          Subscription {gate.status}
          {gate.subscription?.plan ? ` · ${gate.subscription.plan.name}` : ""}.
          Writes enabled.
        </div>
      )}

      <div className="row">
        <div className="card" style={{ flex: 1, minWidth: 160 }}>
          <div className="muted">Clients</div>
          <h2 style={{ fontSize: "1.8rem" }}>{clients}</h2>
          <Link href="/app/clients">Open →</Link>
        </div>
        <div className="card" style={{ flex: 1, minWidth: 160 }}>
          <div className="muted">Loans</div>
          <h2 style={{ fontSize: "1.8rem" }}>{loans}</h2>
          <Link href="/app/loans">Open →</Link>
        </div>
        <div className="card" style={{ flex: 1, minWidth: 160 }}>
          <div className="muted">Collections</div>
          <h2 style={{ fontSize: "1.8rem" }}>{collections}</h2>
          <Link href="/app/collection">Sheet →</Link>
        </div>
      </div>
    </div>
  );
}
