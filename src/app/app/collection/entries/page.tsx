import Link from "next/link";
import { requireOrgUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { toYmd } from "@/domain/lending";
import { CollectionSubnav } from "@/components/CollectionSubnav";

function money(n: number) {
  return n.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default async function DailyCollectionEntriesPage({
  searchParams,
}: {
  searchParams: Promise<{
    date?: string;
    dateFrom?: string;
    dateTo?: string;
    areaId?: string;
    collectorId?: string;
    q?: string;
  }>;
}) {
  const user = await requireOrgUser();
  const params = await searchParams;

  const [areas, collectors] = await Promise.all([
    prisma.area.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: "asc" },
    }),
    prisma.collector.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: "asc" },
    }),
  ]);

  const date = params.date?.trim() || "";
  const dateFrom = params.dateFrom?.trim() || "";
  const dateTo = params.dateTo?.trim() || "";
  const areaId = params.areaId?.trim() || "";
  const collectorId = params.collectorId?.trim() || "";
  const q = params.q?.trim() || "";

  const dateFilter = date
    ? { collectionDate: new Date(date) }
    : dateFrom || dateTo
      ? {
          collectionDate: {
            ...(dateFrom ? { gte: new Date(dateFrom) } : {}),
            ...(dateTo ? { lte: new Date(dateTo) } : {}),
          },
        }
      : {};

  const rows = await prisma.dailyCollection.findMany({
    where: {
      organizationId: user.organizationId,
      ...dateFilter,
      ...(areaId ? { areaId } : {}),
      ...(collectorId ? { collectorId } : {}),
      ...(q
        ? {
            OR: [
              { loan: { jcmtNo: { contains: q, mode: "insensitive" } } },
              { loan: { client: { name: { contains: q, mode: "insensitive" } } } },
            ],
          }
        : {}),
    },
    include: {
      loan: { include: { client: { select: { name: true } } } },
      area: { select: { name: true } },
    },
    orderBy: [{ collectionDate: "desc" }, { createdAt: "desc" }],
    take: 300,
  });

  const collectorById = new Map(collectors.map((c) => [c.id, c.name]));
  const totalAmount = rows.reduce((sum, r) => sum + r.amount, 0);

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="hero-mark">Collection</div>
          <h1>Daily Collection</h1>
          <p className="muted" style={{ margin: 0 }}>
            Posted collection rows (same role as old JCMT Daily Collection).
          </p>
        </div>
        <div className="actions">
          <Link className="btn btn-primary" href="/app/collection">
            Open entry sheet →
          </Link>
        </div>
      </div>

      <CollectionSubnav pathname="/app/collection/entries" />

      <div className="collection-summary">
        <div className="collection-summary-item">
          <span className="collection-summary-label">Rows</span>
          <strong className="collection-summary-value">{rows.length}</strong>
        </div>
        <div className="collection-summary-item">
          <span className="collection-summary-label">Collected</span>
          <strong className="collection-summary-value">
            ₱{money(totalAmount)}
          </strong>
        </div>
        <div className="collection-summary-item">
          <span className="collection-summary-label">Range</span>
          <strong className="collection-summary-value">
            {date ||
              (dateFrom || dateTo
                ? `${dateFrom || "…"} → ${dateTo || "…"}`
                : "All recent")}
          </strong>
        </div>
      </div>

      <form className="card form-grid" method="get">
        <label className="field">
          Single date
          <input type="date" name="date" defaultValue={date} />
        </label>
        <label className="field">
          From
          <input type="date" name="dateFrom" defaultValue={dateFrom} />
        </label>
        <label className="field">
          To
          <input type="date" name="dateTo" defaultValue={dateTo} />
        </label>
        <label className="field">
          Area
          <select name="areaId" defaultValue={areaId}>
            <option value="">All areas</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Collector
          <select name="collectorId" defaultValue={collectorId}>
            <option value="">All collectors</option>
            {collectors.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Search
          <input
            name="q"
            type="search"
            placeholder="Name or JCMT no"
            defaultValue={q}
          />
        </label>
        <div style={{ alignSelf: "end" }}>
          <button className="btn btn-primary" type="submit">
            Filter
          </button>
        </div>
      </form>

      <div className="card table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Date</th>
              <th>Area</th>
              <th>Client</th>
              <th>JCMT No</th>
              <th>Collector</th>
              <th className="money">Amount</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{toYmd(r.collectionDate)}</td>
                <td>{r.area?.name ?? "—"}</td>
                <td>{r.loan.client.name}</td>
                <td>
                  <Link
                    href={`/app/loans/${r.loanId}`}
                    style={{ color: "var(--primary-teal)", fontWeight: 650 }}
                  >
                    {r.loan.jcmtNo}
                  </Link>
                </td>
                <td>
                  {r.collectorId
                    ? collectorById.get(r.collectorId) ?? "—"
                    : "—"}
                </td>
                <td className="money">₱{money(r.amount)}</td>
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="muted">
                  No collections in this filter.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
