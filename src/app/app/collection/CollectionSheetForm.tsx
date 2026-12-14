"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { saveCollectionSheetAction } from "./actions";

type Row = {
  id: string;
  jcmtNo: string;
  clientName: string;
  dueDate: string;
  totalReceivable: number;
  balance: number;
  dailyPayment: number;
  status: string;
  statusKey: string;
  existingAmount: number;
  existingShortOver: number;
};

const STATUS_ORDER = [
  "OVER DUE",
  "PAST DUE",
  "DUE TODAY",
  "FOR DUE",
  "ACTIVE",
  "FULLY PAID",
  "CANCELLED",
];

function money(n: number) {
  return n.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function CollectionSheetForm({
  areaId,
  sheetDate,
  collectorId,
  rows,
  canWrite,
}: {
  areaId: string;
  sheetDate: string;
  collectorId: string;
  rows: Row[];
  canWrite: boolean;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [filter, setFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [amounts, setAmounts] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const r of rows) {
      init[r.id] = r.existingAmount ? String(r.existingAmount) : "";
    }
    return init;
  });
  const [shorts, setShorts] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const r of rows) {
      init[r.id] = r.existingShortOver ? String(r.existingShortOver) : "";
    }
    return init;
  });

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: rows.length };
    for (const status of STATUS_ORDER) counts[status] = 0;
    for (const row of rows) {
      if (counts[row.status] != null) counts[row.status] += 1;
    }
    return counts;
  }, [rows]);

  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.clientName.toLowerCase().includes(q) ||
        r.jcmtNo.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q)
      );
    });
  }, [rows, filter, statusFilter]);

  const grouped = useMemo(() => {
    const map = new Map<string, Row[]>();
    for (const status of STATUS_ORDER) map.set(status, []);
    for (const row of visible) {
      const key = STATUS_ORDER.includes(row.status) ? row.status : "ACTIVE";
      map.get(key)!.push(row);
    }
    return STATUS_ORDER.map((status) => ({
      status,
      rows: map.get(status) || [],
    })).filter((g) => g.rows.length > 0);
  }, [visible]);

  const sheetTotal = useMemo(() => {
    return Object.values(amounts).reduce((sum, v) => sum + (Number(v) || 0), 0);
  }, [amounts]);

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        startTransition(async () => {
          const res = await saveCollectionSheetAction(formData);
          if (!res.ok) {
            setMessage(res.error);
            return;
          }
          setMessage(`Saved ${res.saved} collection row(s).`);
        });
      }}
    >
      <input type="hidden" name="areaId" value={areaId} />
      <input type="hidden" name="sheetDate" value={sheetDate} />
      <input type="hidden" name="collectorId" value={collectorId} />

      <div className="row collection-toolbar">
        <label className="field" style={{ minWidth: 220, flex: 1 }}>
          Search sheet
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Name, JCMT no, status"
          />
        </label>
        <div className="card" style={{ padding: "0.55rem 0.85rem" }}>
          <div className="muted" style={{ fontSize: "0.75rem" }}>
            Sheet collect total
          </div>
          <strong>₱{money(sheetTotal)}</strong>
        </div>
        {canWrite ? (
          <button className="btn btn-primary" type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save collections"}
          </button>
        ) : (
          <div className="alert alert-danger">Writing disabled</div>
        )}
      </div>

      <div className="status-filter-row" role="group" aria-label="Filter by status">
        <button
          type="button"
          className={`status-chip${statusFilter === "ALL" ? " is-active" : ""}`}
          onClick={() => setStatusFilter("ALL")}
        >
          All ({statusCounts.ALL})
        </button>
        {STATUS_ORDER.filter((s) => (statusCounts[s] || 0) > 0).map((status) => (
          <button
            key={status}
            type="button"
            className={`status-chip${statusFilter === status ? " is-active" : ""}`}
            onClick={() => setStatusFilter(status)}
          >
            {status} ({statusCounts[status]})
          </button>
        ))}
      </div>

      {message ? <div className="alert">{message}</div> : null}

      {grouped.map((group) => {
        const bal = group.rows.reduce((s, r) => s + r.balance, 0);
        const recv = group.rows.reduce((s, r) => s + r.totalReceivable, 0);
        const collect = group.rows.reduce(
          (s, r) => s + (Number(amounts[r.id]) || 0),
          0
        );
        return (
          <div className="card table-wrap" key={group.status}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <h2 style={{ margin: 0 }}>
                <span
                  className={`badge ${group.status.toLowerCase().replace(/\s+/g, "-")}`}
                >
                  {group.status}
                </span>{" "}
                <span className="muted">({group.rows.length})</span>
              </h2>
              <div className="muted" style={{ fontSize: "0.85rem" }}>
                Bal ₱{money(bal)} · Recv ₱{money(recv)} · Collect ₱{money(collect)}
              </div>
            </div>
            <table className="data collection-table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>JCMT No</th>
                  <th>Due</th>
                  <th className="money">Receivable</th>
                  <th className="money">Balance</th>
                  <th className="money">Daily</th>
                  <th className="money">Collect</th>
                  <th className="money">Short / over</th>
                </tr>
              </thead>
              <tbody>
                {group.rows.map((row) => (
                  <tr key={row.id}>
                    <td data-label="Client">{row.clientName}</td>
                    <td data-label="JCMT No">
                      <Link
                        href={`/app/loans/${row.id}`}
                        style={{ color: "var(--primary-teal)", fontWeight: 650 }}
                      >
                        {row.jcmtNo}
                      </Link>
                      <input type="hidden" name="loanId" value={row.id} />
                    </td>
                    <td data-label="Due">{row.dueDate}</td>
                    <td className="money" data-label="Receivable">
                      {money(row.totalReceivable)}
                    </td>
                    <td className="money" data-label="Balance">
                      {money(row.balance)}
                    </td>
                    <td className="money" data-label="Daily">
                      {money(row.dailyPayment)}
                    </td>
                    <td className="money" data-label="Collect">
                      <input
                        name={`amount_${row.id}`}
                        type="number"
                        step="0.01"
                        inputMode="decimal"
                        value={amounts[row.id] ?? ""}
                        onChange={(e) =>
                          setAmounts((prev) => ({
                            ...prev,
                            [row.id]: e.target.value,
                          }))
                        }
                        disabled={!canWrite || row.status === "FULLY PAID"}
                        style={{ width: 110, textAlign: "right" }}
                      />
                    </td>
                    <td className="money" data-label="Short / over">
                      <input
                        name={`shortOver_${row.id}`}
                        type="number"
                        step="0.01"
                        inputMode="decimal"
                        value={shorts[row.id] ?? ""}
                        onChange={(e) =>
                          setShorts((prev) => ({
                            ...prev,
                            [row.id]: e.target.value,
                          }))
                        }
                        disabled={!canWrite || row.status === "FULLY PAID"}
                        title="Positive is a short. Negative is an over."
                        style={{ width: 110, textAlign: "right" }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}

      {visible.length === 0 ? (
        <div className="card muted">No loans match this filter.</div>
      ) : null}
    </form>
  );
}
