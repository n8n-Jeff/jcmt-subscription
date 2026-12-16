import Link from "next/link";
import { requireOrgUser, isReadOnly } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getOrgBillingGate } from "@/lib/billing";
import { manilaTodayYmd, parseDateOnly, toYmd } from "@/domain/lending";
import { CollectionSubnav } from "@/components/CollectionSubnav";
import { CollectionSheetForm } from "./CollectionSheetForm";
import { loadCollectionSheetRows } from "./sheet-data";

export default async function CollectionPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; areaId?: string; collectorId?: string }>;
}) {
  const user = await requireOrgUser();
  const params = await searchParams;
  const areas = await prisma.area.findMany({
    where: { organizationId: user.organizationId },
    orderBy: { name: "asc" },
  });

  const parsedDate = parseDateOnly(params.date?.trim() || "");
  const sheetDate = parsedDate ? toYmd(parsedDate) : manilaTodayYmd();
  const requestedArea = params.areaId || "";
  const areaId = areas.some((area) => area.id === requestedArea)
    ? requestedArea
    : areas[0]?.id || "";
  const gate = await getOrgBillingGate(user.organizationId);
  const canWrite = gate.canWrite && !isReadOnly(user);

  const collectors = areaId
    ? await prisma.collector.findMany({
        where: {
          organizationId: user.organizationId,
          active: true,
          OR: [{ areaId }, { areaId: null }],
        },
        orderBy: { name: "asc" },
      })
    : [];

  const assignment = areaId
    ? await prisma.collectorAssignment.findUnique({
        where: {
          organizationId_areaId_assignmentDate: {
            organizationId: user.organizationId,
            areaId,
            assignmentDate: new Date(sheetDate),
          },
        },
      })
    : null;

  const knownCollector = (id: string | null | undefined) =>
    Boolean(id && collectors.some((collector) => collector.id === id));
  const collectorId = knownCollector(params.collectorId)
    ? params.collectorId!
    : knownCollector(assignment?.collectorId)
      ? assignment!.collectorId
      : collectors.find((c) => c.areaId === areaId)?.id || collectors[0]?.id || "";

  const rows = areaId
    ? await loadCollectionSheetRows(user.organizationId, areaId, sheetDate)
    : [];

  const areaName = areas.find((a) => a.id === areaId)?.name ?? "";
  const collectorName = collectors.find((c) => c.id === collectorId)?.name ?? "";
  const printHref = areaId
    ? `/app/collection/print?date=${encodeURIComponent(sheetDate)}&areaId=${encodeURIComponent(areaId)}${
        collectorId ? `&collectorId=${encodeURIComponent(collectorId)}` : ""
      }`
    : null;

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="hero-mark">Collection</div>
          <h1>Daily Collection Entry</h1>
          <p className="muted" style={{ margin: 0 }}>
            Status buckets vs sheet date. Saves update loan totals only — no GL
            in v1.
          </p>
        </div>
        {printHref ? (
          <div className="actions">
            <Link className="btn btn-primary" href={printHref} target="_blank">
              Print view
            </Link>
          </div>
        ) : null}
      </div>

      <CollectionSubnav pathname="/app/collection" />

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
          <label className="field">
            Collector
            <select name="collectorId" defaultValue={collectorId}>
              <option value="">All / unassigned</option>
              {collectors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.areaId === areaId ? " (area)" : ""}
                </option>
              ))}
            </select>
          </label>
          <button className="btn" type="submit">
            Load sheet
          </button>
        </form>
        {collectorName || areaName ? (
          <p className="muted" style={{ marginTop: "0.75rem", marginBottom: 0, fontSize: "0.85rem" }}>
            {areaName ? <>Area <strong>{areaName}</strong></> : null}
            {areaName && collectorName ? " · " : null}
            {collectorName ? <>Collector <strong>{collectorName}</strong></> : null}
          </p>
        ) : null}
      </div>

      {!gate.canWrite ? (
        <div className="alert alert-danger">
          Billing locked ({gate.effectiveStatus ?? gate.status ?? "none"}). Open
          Billing to submit a GCash reference.
        </div>
      ) : null}

      {areaId ? (
        <CollectionSheetForm
          areaId={areaId}
          sheetDate={sheetDate}
          collectorId={collectorId}
          rows={rows}
          canWrite={canWrite}
        />
      ) : (
        <div className="card muted">Create an area first.</div>
      )}
    </div>
  );
}
