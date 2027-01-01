import Link from "next/link";
import { requireOrgUser, isReadOnly } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  computeLoanFigures,
  manilaTodayYmd,
  statusCssKey,
  toYmd,
} from "@/domain/lending";
import { createLoanAction } from "./actions";

function money(n: number) {
  return n.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const STATUS_FILTERS = [
  { id: "ALL", label: "All", match: (_s: string) => true },
  {
    id: "DUE",
    label: "Due / for due",
    match: (s: string) => s === "DUE TODAY" || s === "FOR DUE",
  },
  {
    id: "OVERDUE",
    label: "Past / over due",
    match: (s: string) => s === "OVER DUE" || s === "PAST DUE",
  },
  {
    id: "ACTIVE",
    label: "Active",
    match: (s: string) => s === "ACTIVE",
  },
  {
    id: "PAID",
    label: "Fully paid",
    match: (s: string) => s === "FULLY PAID",
  },
] as const;

export default async function LoansPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; due?: string; page?: string }>;
}) {
  const user = await requireOrgUser();
  const params = await searchParams;
  const readOnly = isReadOnly(user);
  const today = manilaTodayYmd();
  const dueFilter =
    params.due && /^\d{4}-\d{2}-\d{2}$/.test(params.due) ? params.due : null;
  const statusId =
    STATUS_FILTERS.find((f) => f.id === params.status)?.id ?? "ALL";
  const statusFilter =
    STATUS_FILTERS.find((f) => f.id === statusId) ?? STATUS_FILTERS[0];

  const [loans, clients] = await Promise.all([
    prisma.loan.findMany({
      where: { organizationId: user.organizationId },
      include: { client: true, area: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.client.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: "asc" },
    }),
  ]);

  const liveRows = loans.map((loan) => {
    const live = computeLoanFigures({
      principal: loan.principal,
      termMonths: loan.termMonths,
      interestRate: loan.interestRate,
      additionalInterest: loan.additionalInterest,
      totalPayment: loan.totalPayment,
      shortOver: loan.shortOver,
      priorSystemFullyPaid: loan.priorSystemFullyPaid,
      penalty: loan.penalty,
      transferredOut: loan.transferredOut,
      dueDate: loan.dueDate,
      referenceDate: today,
    });
    return { loan, live };
  });

  const scopedRows = dueFilter
    ? liveRows.filter(
        (r) =>
          toYmd(r.loan.dueDate) === dueFilter &&
          r.live.status !== "FULLY PAID" &&
          r.live.status !== "CANCELLED" &&
          r.live.status !== "Transferred to another account"
      )
    : liveRows;

  const counts = Object.fromEntries(
    STATUS_FILTERS.map((f) => [
      f.id,
      scopedRows.filter((r) => f.match(r.live.status)).length,
    ])
  ) as Record<string, number>;

  const matching = scopedRows.filter((r) => statusFilter.match(r.live.status));
  const PAGE_SIZE = 50;
  const pageCount = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const pageRaw = Number(params.page ?? "1");
  const page = Number.isInteger(pageRaw) ? Math.min(Math.max(pageRaw, 1), pageCount) : 1;
  const visible = matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pageHref = (n: number) => {
    const q = new URLSearchParams();
    if (statusId !== "ALL") q.set("status", statusId);
    if (dueFilter) q.set("due", dueFilter);
    if (n > 1) q.set("page", String(n));
    const qs = q.toString();
    return qs ? `/app/loans?${qs}` : "/app/loans";
  };
  const dueBalance = dueFilter
    ? scopedRows.reduce((sum, r) => sum + r.live.balance, 0)
    : 0;
  const dueLabel = dueFilter
    ? new Date(`${dueFilter}T12:00:00`).toLocaleDateString("en-PH", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : "";

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="hero-mark">Loans</div>
          <h1>{dueFilter ? "Due day" : "Loan book"}</h1>
          <p className="muted" style={{ margin: 0 }}>
            Live status vs Manila today ({today}). Open a JCMT No for the ledger.
          </p>
        </div>
        <div className="actions">
          {dueFilter ? (
            <>
              <Link className="btn" href="/app/calendar">
                ← Calendar
              </Link>
              <Link className="btn" href="/app/loans">
                Clear filter
              </Link>
            </>
          ) : null}
          {!readOnly && !dueFilter ? (
            <a className="btn btn-primary" href="#add-loan">
              Add loan
            </a>
          ) : null}
        </div>
      </div>

      {dueFilter ? (
        <div className="due-banner">
          <div>
            <p className="due-banner-title">{dueLabel}</p>
            <p className="due-banner-meta">
              {scopedRows.length} open loan
              {scopedRows.length === 1 ? "" : "s"} · balance ₱
              {money(dueBalance)}
            </p>
          </div>
          <Link
            className="btn btn-primary"
            href={`/app/collection?date=${encodeURIComponent(dueFilter)}`}
          >
            Open collection sheet
          </Link>
        </div>
      ) : null}

      {!readOnly && !dueFilter ? (
        <div className="card" id="add-loan">
          <h2>Add loan</h2>
          <form action={createLoanAction} className="form-grid">
            <label className="field">
              Client
              <select name="clientId" required defaultValue="">
                <option value="" disabled>
                  Select…
                </option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              JCMT No
              <input name="jcmtNo" required placeholder="JCMT-AREA1-001" />
            </label>
            <label className="field">
              Principal
              <input name="principal" type="number" step="0.01" required />
            </label>
            <label className="field">
              Interest rate (decimal)
              <input
                name="interestRate"
                type="number"
                step="0.01"
                defaultValue="0.10"
              />
            </label>
            <label className="field">
              Term (months)
              <select name="termMonths" defaultValue="2">
                <option value="1">1</option>
                <option value="2">2</option>
              </select>
            </label>
            <label className="field">
              Service charge
              <input name="serviceCharge" type="number" step="0.01" defaultValue="0" />
            </label>
            <label className="field">
              Additional interest
              <input
                name="additionalInterest"
                type="number"
                step="0.01"
                defaultValue="0"
              />
            </label>
            <label className="field">
              Loan date
              <input name="loanDate" type="date" required />
            </label>
            <label className="field">
              Due date
              <input name="dueDate" type="date" required />
            </label>
            <div style={{ alignSelf: "end" }}>
              <button className="btn btn-primary" type="submit">
                Save loan
              </button>
            </div>
          </form>
        </div>
      ) : null}

      <div className="status-filter-row" role="navigation" aria-label="Filter loans">
        {STATUS_FILTERS.map((f) => {
          const qs = new URLSearchParams();
          if (f.id !== "ALL") qs.set("status", f.id);
          if (dueFilter) qs.set("due", dueFilter);
          const href = qs.toString() ? `/app/loans?${qs}` : "/app/loans";
          return (
            <Link
              key={f.id}
              href={href}
              className={`status-chip${statusId === f.id ? " is-active" : ""}`}
            >
              {f.label} ({counts[f.id] ?? 0})
            </Link>
          );
        })}
      </div>

      <div className="card table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>JCMT No</th>
              <th>Client</th>
              <th>Area</th>
              <th>Due</th>
              <th className="money">Receivable</th>
              <th className="money">Balance</th>
              <th className="money">Daily</th>
              <th>Live status</th>
            </tr>
          </thead>
          <tbody>
            {visible.map(({ loan, live }) => (
              <tr key={loan.id}>
                <td>
                  <Link
                    href={`/app/loans/${loan.id}`}
                    style={{ color: "var(--primary-teal)", fontWeight: 650 }}
                  >
                    {loan.jcmtNo}
                  </Link>
                </td>
                <td>
                  <Link href={`/app/clients/${loan.clientId}`}>
                    {loan.client.name}
                  </Link>
                </td>
                <td>{loan.area?.name ?? "—"}</td>
                <td>{loan.dueDate.toISOString().slice(0, 10)}</td>
                <td className="money">{money(live.totalReceivable)}</td>
                <td className="money">{money(live.balance)}</td>
                <td className="money">{money(live.dailyPayment)}</td>
                <td>
                  <span className={`badge ${statusCssKey(live.status)}`}>
                    {live.status || "—"}
                  </span>
                </td>
              </tr>
            ))}
            {visible.length === 0 ? (
              <tr>
                <td colSpan={8} className="muted">
                  No loans match this filter.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
        {pageCount > 1 ? (
          <div className="actions" style={{ marginTop: 12, alignItems: "center" }}>
            {page > 1 ? (
              <Link className="btn" href={pageHref(page - 1)}>
                ← Previous
              </Link>
            ) : null}
            <span className="muted">
              Page {page} of {pageCount} · {matching.length} loans
            </span>
            {page < pageCount ? (
              <Link className="btn" href={pageHref(page + 1)}>
                Next →
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
