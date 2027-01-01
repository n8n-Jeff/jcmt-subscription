import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getOrgBillingGate } from "@/lib/billing";
import { manilaTodayYmd, parseDateOnly } from "@/domain/lending";
import { buildDashboardPayload } from "@/lib/dashboard";
import { MovableDashboard } from "@/components/MovableDashboard";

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

  const today = manilaTodayYmd();
  const [
    org,
    clients,
    loans,
    todayCollectionRows,
    gate,
    areas,
    areaRows,
    collectors,
  ] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: orgId },
      select: { setupComplete: true },
    }),
    prisma.client.count({ where: { organizationId: orgId } }),
    prisma.loan.findMany({
      where: { organizationId: orgId },
      select: {
        principal: true,
        termMonths: true,
        interestRate: true,
        additionalInterest: true,
        totalPayment: true,
        shortOver: true,
        priorSystemFullyPaid: true,
        penalty: true,
        transferredOut: true,
        dueDate: true,
        areaId: true,
      },
    }),
    prisma.dailyCollection.findMany({
      where: {
        organizationId: orgId,
        collectionDate: parseDateOnly(today) ?? new Date(today),
      },
      select: { areaId: true, amount: true },
    }),
    getOrgBillingGate(orgId),
    prisma.area.count({ where: { organizationId: orgId } }),
    prisma.area.findMany({
      where: { organizationId: orgId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.collector.count({
      where: { organizationId: orgId, active: true },
    }),
  ]);

  const dash = buildDashboardPayload({
    clients,
    areas,
    collectors,
    loans,
    areaNames: areaRows,
    todayCollections: todayCollectionRows,
    today,
  });

  const checklist = [
    { id: "areas", label: "Create at least one area", done: areas > 0, href: "/app/setup" },
    {
      id: "collectors",
      label: "Add an active collector",
      done: collectors > 0,
      href: "/app/setup",
    },
    { id: "clients", label: "Add a client", done: clients > 0, href: "/app/clients" },
    {
      id: "loans",
      label: "Create a loan",
      done: loans.length > 0,
      href: "/app/loans",
    },
    {
      id: "billing",
      label: "Billing trial or active",
      done: gate.canWrite,
      href: "/app/billing",
    },
  ];
  const checklistDone = checklist.every((c) => c.done);
  const showChecklist = !org?.setupComplete || !checklistDone;

  if (checklistDone && org && !org.setupComplete) {
    await prisma.organization.update({
      where: { id: orgId },
      data: { setupComplete: true },
    });
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="hero-mark">Workspace</div>
          <h1>Welcome, {user.fullName}</h1>
          <p className="muted" style={{ margin: 0 }}>
            Manila {today}. {areas} area{areas === 1 ? "" : "s"} · {collectors}{" "}
            active collector{collectors === 1 ? "" : "s"}.
          </p>
        </div>
        <div className="actions">
          <Link href="/app/collection" className="btn btn-primary">
            Open collection
          </Link>
        </div>
      </div>

      {!gate.canWrite ? (
        <div className="alert alert-danger">
          Subscription status: {gate.effectiveStatus ?? gate.status ?? "none"}.
          Collection posting is locked until billing is active or trial is
          valid.
        </div>
      ) : (
        <div className="alert alert-ok">
          Subscription {gate.effectiveStatus ?? gate.status}
          {gate.subscription?.plan ? ` · ${gate.subscription.plan.name}` : ""}.
          Writes enabled.
        </div>
      )}

      {showChecklist && !checklistDone ? (
        <div className="card">
          <h2>Setup checklist</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            Finish these so collectors can run a daily sheet.
          </p>
          <ul className="setup-checklist">
            {checklist.map((item) => (
              <li key={item.id} className={item.done ? "is-done" : undefined}>
                <span aria-hidden>{item.done ? "✓" : "○"}</span>{" "}
                {item.done ? (
                  item.label
                ) : (
                  <Link href={item.href}>{item.label}</Link>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <MovableDashboard data={dash} />
    </div>
  );
}
