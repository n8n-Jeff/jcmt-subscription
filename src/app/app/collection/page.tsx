import { requireOrgUser, isReadOnly } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getOrgBillingGate } from "@/lib/billing";
import {
  computeLoanFigures,
  manilaTodayYmd,
  statusCssKey,
} from "@/domain/lending";
import { CollectionSheetForm } from "./CollectionSheetForm";

export default async function CollectionPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; areaId?: string }>;
}) {
  const user = await requireOrgUser();
  const params = await searchParams;
  const areas = await prisma.area.findMany({
    where: { organizationId: user.organizationId },
    orderBy: { name: "asc" },
  });

  const sheetDate = params.date || "2025-11-06" || manilaTodayYmd();
  const areaId = params.areaId || areas[0]?.id || "";
  const gate = await getOrgBillingGate(user.organizationId);
  const canWrite = gate.canWrite && !isReadOnly(user);

  const loans = areaId
    ? await prisma.loan.findMany({
        where: { organizationId: user.organizationId, areaId },
        include: {
          client: true,
          collections: {
            where: { collectionDate: new Date(sheetDate) },
          },
        },
        orderBy: { jcmtNo: "asc" },
      })
    : [];

  const rows = loans
    .map((loan) => {
      const live = computeLoanFigures({
        principal: loan.principal,
        termMonths: loan.termMonths,
        interestRate: loan.interestRate,
        additionalInterest: loan.additionalInterest,
        totalPayment: loan.totalPayment,
        shortOver: loan.shortOver,
        priorSystemFullyPaid: loan.priorSystemFullyPaid,
        dueDate: loan.dueDate,
        referenceDate: sheetDate,
      });
      return {
        id: loan.id,
        jcmtNo: loan.jcmtNo,
        clientName: loan.client.name,
        dueDate: loan.dueDate.toISOString().slice(0, 10),
        totalReceivable: live.totalReceivable,
        balance: live.balance,
        dailyPayment: live.dailyPayment,
        status: live.status,
        statusKey: statusCssKey(live.status),
        existingAmount: loan.collections[0]?.amount ?? 0,
        sort: live.status,
      };
    })
    .sort((a, b) => {
      const order = [
        "OVER DUE",
        "PAST DUE",
        "DUE TODAY",
        "FOR DUE",
        "ACTIVE",
        "FULLY PAID",
        "CANCELLED",
      ];
      return order.indexOf(a.status) - order.indexOf(b.status);
    });

  return (
    <div className="stack">
      <div>
        <h1>Daily collection sheet</h1>
        <p className="muted">
          Status buckets vs sheet date (same rules as JCMT). Saves update loan
          totals only — no GL postings in v1.
        </p>
      </div>

      <div className="card">
        <form method="get" className="row">
          <label className="field">
            Sheet date
            <input type="date" name="date" defaultValue={sheetDate} />
          </label>
          <label className="field">
            Area
            <select name="areaId" defaultValue={areaId}>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <button className="btn" type="submit">
            Load sheet
          </button>
        </form>
      </div>

      {!gate.canWrite ? (
        <div className="alert alert-danger">
          Billing locked ({gate.status}). Open Billing to submit a GCash
          reference.
        </div>
      ) : null}

      {areaId ? (
        <CollectionSheetForm
          areaId={areaId}
          sheetDate={sheetDate}
          rows={rows}
          canWrite={canWrite}
        />
      ) : (
        <div className="card muted">Create an area first.</div>
      )}
    </div>
  );
}
