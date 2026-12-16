import Link from "next/link";
import { requireOrgUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { manilaTodayYmd, parseDateOnly, toYmd } from "@/domain/lending";
import { loadCollectionSheetRows } from "../sheet-data";
import { PrintButton } from "../PrintButton";

function money(n: number) {
  return n.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const STATUS_ORDER = [
  "OVER DUE",
  "PAST DUE",
  "DUE TODAY",
  "FOR DUE",
  "ACTIVE",
  "FULLY PAID",
  "CANCELLED",
];

export default async function CollectionPrintPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; areaId?: string; collectorId?: string }>;
}) {
  const user = await requireOrgUser();
  const params = await searchParams;
  const parsedDate = parseDateOnly(params.date?.trim() || "");
  const sheetDate = parsedDate ? toYmd(parsedDate) : manilaTodayYmd();
  const areaId = params.areaId || "";

  if (!areaId) {
    return (
      <div className="stack print-sheet">
        <p className="muted">Pick an area from the collection sheet first.</p>
        <Link className="btn" href="/app/collection">
          Back to sheet
        </Link>
      </div>
    );
  }

  const area = await prisma.area.findFirst({
    where: { id: areaId, organizationId: user.organizationId },
  });
  if (!area) {
    return (
      <div className="stack print-sheet">
        <p className="muted">That area is not in this workspace.</p>
        <Link className="btn" href="/app/collection">
          Back to sheet
        </Link>
      </div>
    );
  }

  const [collector, org, rows] = await Promise.all([
    params.collectorId
      ? prisma.collector.findFirst({
          where: {
            id: params.collectorId,
            organizationId: user.organizationId,
          },
        })
      : Promise.resolve(null),
    prisma.organization.findUnique({
      where: { id: user.organizationId },
      select: { name: true },
    }),
    loadCollectionSheetRows(user.organizationId, area.id, sheetDate),
  ]);

  const grouped = STATUS_ORDER.map((status) => ({
    status,
    rows: rows.filter((r) => r.status === status),
  })).filter((g) => g.rows.length > 0);

  const totalBalance = rows.reduce((s, r) => s + r.balance, 0);
  const totalCollect = rows.reduce((s, r) => s + r.existingAmount, 0);
  const backHref = `/app/collection?date=${encodeURIComponent(sheetDate)}&areaId=${encodeURIComponent(areaId)}${
    params.collectorId
      ? `&collectorId=${encodeURIComponent(params.collectorId)}`
      : ""
  }`;

  return (
    <div className="print-sheet stack">
      <div className="row no-print" style={{ justifyContent: "space-between" }}>
        <Link className="btn" href={backHref}>
          Back to sheet
        </Link>
        <PrintButton />
      </div>

      <header className="print-header">
        <div className="hero-mark">{org?.name || "Lending Subscription"}</div>
        <h1>Daily collection sheet</h1>
        <p className="muted">
          Date <strong>{sheetDate}</strong>
          {area ? (
            <>
              {" "}
              · Area <strong>{area.name}</strong>
            </>
          ) : null}
          {collector ? (
            <>
              {" "}
              · Collector <strong>{collector.name}</strong>
            </>
          ) : null}
        </p>
        <p className="muted" style={{ fontSize: "0.85rem" }}>
          Loans {rows.length} · Balance ₱{money(totalBalance)} · Collected ₱
          {money(totalCollect)}
        </p>
      </header>

      {grouped.map((group) => {
        const bal = group.rows.reduce((s, r) => s + r.balance, 0);
        const collect = group.rows.reduce((s, r) => s + r.existingAmount, 0);
        return (
          <section key={group.status} className="print-section">
            <h2>
              {group.status}{" "}
              <span className="muted">
                ({group.rows.length}) · Bal ₱{money(bal)} · Collect ₱
                {money(collect)}
              </span>
            </h2>
            <table className="data print-table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>JCMT No</th>
                  <th>Due</th>
                  <th className="money">Receivable</th>
                  <th className="money">Balance</th>
                  <th className="money">Daily</th>
                  <th className="money">Collect</th>
                </tr>
              </thead>
              <tbody>
                {group.rows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.clientName}</td>
                    <td>{row.jcmtNo}</td>
                    <td>{row.dueDate}</td>
                    <td className="money">{money(row.totalReceivable)}</td>
                    <td className="money">{money(row.balance)}</td>
                    <td className="money">{money(row.dailyPayment)}</td>
                    <td className="money">
                      {row.existingAmount ? money(row.existingAmount) : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}

      {rows.length === 0 ? (
        <p className="muted">No loans in this area for the selected date.</p>
      ) : null}
    </div>
  );
}
