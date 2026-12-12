import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getOrgBillingGate } from "@/lib/billing";
import { computeLoanFigures, manilaTodayYmd } from "@/domain/lending";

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
  const [org, clients, loans, todayCollections, gate, areas, collectors] =
    await Promise.all([
      prisma.organization.findUnique({
        where: { id: orgId },
        select: { setupComplete: true },
      }),
      prisma.client.count({ where: { organizationId: orgId } }),
      prisma.loan.findMany({ where: { organizationId: orgId } }),
      prisma.dailyCollection.count({
        where: {
          organizationId: orgId,
          collectionDate: new Date(today),
        },
      }),
      getOrgBillingGate(orgId),
      prisma.area.count({ where: { organizationId: orgId } }),
      prisma.collector.count({
        where: { organizationId: orgId, active: true },
      }),
    ]);

  let dueToday = 0;
  let overdue = 0;
  for (const loan of loans) {
    const live = computeLoanFigures({
      principal: loan.principal,
      termMonths: loan.termMonths,
      interestRate: loan.interestRate,
      additionalInterest: loan.additionalInterest,
      totalPayment: loan.totalPayment,
      shortOver: loan.shortOver,
      priorSystemFullyPaid: loan.priorSystemFullyPaid,
      dueDate: loan.dueDate,
      referenceDate: today,
    });
    if (live.status === "DUE TODAY" || live.status === "FOR DUE") dueToday += 1;
    if (live.status === "OVER DUE" || live.status === "PAST DUE") overdue += 1;
  }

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
      <div>
        <div className="hero-mark">Workspace</div>
        <h1>Welcome, {user.fullName}</h1>
        <p className="muted">
          Manila {today}. {areas} area{areas === 1 ? "" : "s"} · {collectors}{" "}
          active collector{collectors === 1 ? "" : "s"}.
        </p>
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

      <div className="row">
        <div className="card" style={{ flex: 1, minWidth: 160 }}>
          <div className="muted">Clients</div>
          <h2 style={{ fontSize: "1.8rem" }}>{clients}</h2>
          <Link href="/app/clients">Open →</Link>
        </div>
        <div className="card" style={{ flex: 1, minWidth: 160 }}>
          <div className="muted">Loans</div>
          <h2 style={{ fontSize: "1.8rem" }}>{loans.length}</h2>
          <Link href="/app/loans">Open →</Link>
        </div>
        <div className="card" style={{ flex: 1, minWidth: 160 }}>
          <div className="muted">Collected today</div>
          <h2 style={{ fontSize: "1.8rem" }}>{todayCollections}</h2>
          <Link href="/app/collection">Sheet →</Link>
        </div>
      </div>

      <div className="row">
        <div className="card" style={{ flex: 1, minWidth: 160 }}>
          <div className="muted">Due / for due</div>
          <h2 style={{ fontSize: "1.8rem" }}>{dueToday}</h2>
          <Link href="/app/loans?status=DUE">Loans →</Link>
        </div>
        <div className="card" style={{ flex: 1, minWidth: 160 }}>
          <div className="muted">Past / over due</div>
          <h2 style={{ fontSize: "1.8rem" }}>{overdue}</h2>
          <Link href="/app/loans?status=OVERDUE">Loans →</Link>
        </div>
        <div className="card" style={{ flex: 1, minWidth: 160 }}>
          <div className="muted">Setup</div>
          <h2 style={{ fontSize: "1.1rem", marginTop: "0.65rem" }}>
            Areas & collectors
          </h2>
          <Link href="/app/setup">Manage →</Link>
        </div>
      </div>
    </div>
  );
}
