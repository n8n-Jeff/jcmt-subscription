import Link from "next/link";
import { requireOrgUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { dateOnlyNext, manilaTodayYmd, parseDateOnly, toYmd } from "@/domain/lending";
import { CollectionSubnav } from "@/components/CollectionSubnav";

function money(n: number) {
  return n.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function areaRef(areaName: string, ymd: string) {
  const num = areaName.replace(/\D+/g, "") || "X";
  return `COL-AREA${num}-${ymd}`;
}

export default async function CollectionTablePage({
  searchParams,
}: {
  searchParams: Promise<{
    areaId?: string;
    dateFrom?: string;
    dateTo?: string;
    collectorId?: string;
    q?: string;
  }>;
}) {
  const user = await requireOrgUser();
  const params = await searchParams;
  const today = manilaTodayYmd();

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

  const latest = params.areaId
    ? null
    : await prisma.dailyCollection.findFirst({
        where: { organizationId: user.organizationId },
        orderBy: { collectionDate: "desc" },
        select: { areaId: true },
      });
  const requestedArea = params.areaId?.trim() || "";
  const ownedRequested = areas.some((area) => area.id === requestedArea)
    ? requestedArea
    : "";
  const latestOwned =
    latest?.areaId && areas.some((area) => area.id === latest.areaId)
      ? latest.areaId
      : "";
  const areaId = ownedRequested || latestOwned || areas[0]?.id || "";
  const dateFrom = params.dateFrom?.trim() || "";
  const dateTo = params.dateTo?.trim() || "";
  const requestedCollector = params.collectorId?.trim() || "";
  const collectorId = collectors.some((collector) => collector.id === requestedCollector)
    ? requestedCollector
    : "";
  const q = params.q?.trim().toLowerCase().slice(0, 80) || "";
  const fromDay = parseDateOnly(dateFrom);
  const toDay = parseDateOnly(dateTo);

  const rows = areaId
    ? await prisma.dailyCollection.findMany({
        where: {
          organizationId: user.organizationId,
          areaId,
          ...(collectorId ? { collectorId } : {}),
          ...(fromDay || toDay
            ? {
                collectionDate: {
                  ...(fromDay ? { gte: fromDay } : {}),
                  ...(toDay ? { lt: dateOnlyNext(toDay) } : {}),
                },
              }
            : {}),
        },
        include: {
          area: { select: { name: true } },
        },
        orderBy: [{ collectionDate: "desc" }],
        take: 5000,
      })
    : [];

  const collectorById = new Map(collectors.map((c) => [c.id, c.name]));
  const areaName = areas.find((a) => a.id === areaId)?.name ?? "";

  type Agg = {
    ymd: string;
    areaId: string;
    areaName: string;
    count: number;
    amount: number;
    collectors: Set<string>;
  };
  const byKey = new Map<string, Agg>();
  for (const r of rows) {
    const ymd = toYmd(r.collectionDate);
    const key = `${ymd}|${r.areaId ?? ""}`;
    let agg = byKey.get(key);
    if (!agg) {
      agg = {
        ymd,
        areaId: r.areaId ?? "",
        areaName: r.area?.name ?? areaName,
        count: 0,
        amount: 0,
        collectors: new Set(),
      };
      byKey.set(key, agg);
    }
    agg.count += 1;
    agg.amount += r.amount;
    if (r.collectorId) {
      const name = collectorById.get(r.collectorId);
      if (name) agg.collectors.add(name);
    }
  }

  let table = Array.from(byKey.values()).sort((a, b) =>
    a.ymd < b.ymd ? 1 : a.ymd > b.ymd ? -1 : 0
  );
  if (q) {
    table = table.filter(
      (r) =>
        r.ymd.includes(q) ||
        r.areaName.toLowerCase().includes(q) ||
        areaRef(r.areaName, r.ymd).toLowerCase().includes(q) ||
        Array.from(r.collectors).some((c) => c.toLowerCase().includes(q))
    );
  }

  const grand = table.reduce((s, r) => s + r.amount, 0);

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="hero-mark">Collection</div>
          <h1>Collection Table</h1>
          <p className="muted" style={{ margin: 0 }}>
            Totals by collection date and area (same role as old JCMT Collection
            Table).
          </p>
        </div>
      </div>

      <CollectionSubnav pathname="/app/collection/table" />

      <div className="collection-summary">
        <div className="collection-summary-item">
          <span className="collection-summary-label">Area</span>
          <strong className="collection-summary-value">
            {areaName || "—"}
          </strong>
        </div>
        <div className="collection-summary-item">
          <span className="collection-summary-label">Days</span>
          <strong className="collection-summary-value">{table.length}</strong>
        </div>
        <div className="collection-summary-item">
          <span className="collection-summary-label">Grand total</span>
          <strong className="collection-summary-value">₱{money(grand)}</strong>
        </div>
      </div>

      <form className="card form-grid" method="get">
        <label className="field">
          Area
          <select name="areaId" defaultValue={areaId} required>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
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
            placeholder="Date, area, ref, collector"
            defaultValue={params.q?.trim() || ""}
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
              <th>Reference</th>
              <th>Date</th>
              <th>Area</th>
              <th>Collectors</th>
              <th>Rows</th>
              <th className="money">Collected</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {table.map((r) => (
              <tr key={`${r.ymd}-${r.areaId}`}>
                <td>{areaRef(r.areaName, r.ymd)}</td>
                <td>{r.ymd}</td>
                <td>{r.areaName}</td>
                <td>
                  {r.collectors.size
                    ? Array.from(r.collectors).join(", ")
                    : "—"}
                </td>
                <td>{r.count}</td>
                <td className="money">₱{money(r.amount)}</td>
                <td>
                  <Link
                    className="btn btn-ghost"
                    href={`/app/collection?date=${encodeURIComponent(r.ymd)}&areaId=${encodeURIComponent(r.areaId)}`}
                  >
                    Sheet →
                  </Link>
                </td>
              </tr>
            ))}
            {table.length === 0 ? (
              <tr>
                <td colSpan={7} className="muted">
                  No collection days for this filter
                  {areaId ? "" : " — pick an area"}.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
        {!dateFrom && !dateTo ? (
          <p className="muted" style={{ marginBottom: 0, fontSize: "0.85rem" }}>
            Tip: leave From/To empty to show all dates for the area (capped).
            Default sheet date today is {today}.
          </p>
        ) : null}
      </div>
    </div>
  );
}
