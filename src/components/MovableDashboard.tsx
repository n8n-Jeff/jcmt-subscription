"use client";

import Link from "next/link";
import {
  useEffect,
  useMemo,
  useState,
  type DragEvent,
  type ReactNode,
} from "react";
import {
  DEFAULT_DASH_ORDER,
  money,
  type DashWidgetId,
  type DashboardPayload,
} from "@/lib/dashboard";

const STORAGE_KEY = "jcmt-dash-order-v1";

function loadOrder(): DashWidgetId[] {
  if (typeof window === "undefined") return DEFAULT_DASH_ORDER;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_DASH_ORDER;
    const parsed = JSON.parse(raw) as string[];
    const known = new Set(DEFAULT_DASH_ORDER);
    const cleaned = parsed.filter((id): id is DashWidgetId =>
      known.has(id as DashWidgetId)
    );
    for (const id of DEFAULT_DASH_ORDER) {
      if (!cleaned.includes(id)) cleaned.push(id);
    }
    return cleaned;
  } catch {
    return DEFAULT_DASH_ORDER;
  }
}

function StatCard({
  label,
  value,
  href,
  hrefLabel,
}: {
  label: string;
  value: string | number;
  href?: string;
  hrefLabel?: string;
}) {
  return (
    <div className="card dash-stat">
      <div className="muted" style={{ fontSize: "0.82rem", fontWeight: 650 }}>
        {label}
      </div>
      <div className="dash-stat-value">{value}</div>
      {href ? (
        <Link href={href}>{hrefLabel ?? "Open →"}</Link>
      ) : null}
    </div>
  );
}

export function MovableDashboard({ data }: { data: DashboardPayload }) {
  const [order, setOrder] = useState<DashWidgetId[]>(DEFAULT_DASH_ORDER);
  const [dragging, setDragging] = useState<DashWidgetId | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setOrder(loadOrder());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(order));
  }, [order, ready]);

  const widgets = useMemo(() => {
    const map: Record<DashWidgetId, { title: string; body: ReactNode }> = {
        clients: {
          title: "Clients",
          body: (
            <StatCard
              label="Clients"
              value={data.clients}
              href="/app/clients"
            />
          ),
        },
        loans: {
          title: "Loans",
          body: (
            <StatCard label="Loans" value={data.loans} href="/app/loans" />
          ),
        },
        collectedToday: {
          title: "Collected today",
          body: (
            <StatCard
              label="Collected today"
              value={`${data.collectedTodayCount} · ₱${money(data.collectedTodayAmount)}`}
              href="/app/collection"
              hrefLabel="Sheet →"
            />
          ),
        },
        dueToday: {
          title: "Due / for due",
          body: (
            <StatCard
              label="Due / for due"
              value={data.dueToday}
              href="/app/loans?status=DUE"
              hrefLabel="Loans →"
            />
          ),
        },
        overdue: {
          title: "Past / over due",
          body: (
            <StatCard
              label="Past / over due"
              value={data.overdue}
              href="/app/loans?status=OVERDUE"
              hrefLabel="Loans →"
            />
          ),
        },
        receivables: {
          title: "Open receivables",
          body: (
            <StatCard
              label="Open receivables"
              value={`₱${money(data.receivables)}`}
              href="/app/charts"
              hrefLabel="KPIs →"
            />
          ),
        },
        overdueBalance: {
          title: "Past/over due balance",
          body: (
            <StatCard
              label="Past/over due balance"
              value={`₱${money(data.overdueBalance)}`}
              href="/app/charts"
              hrefLabel="KPIs →"
            />
          ),
        },
        statusBreakdown: {
          title: "Loan status",
          body: (
            <div className="card dash-panel">
              <h2>Loan status</h2>
              <p className="muted" style={{ marginTop: 0 }}>
                Live status vs Manila {data.today}.
              </p>
              <div className="table-wrap">
                <table className="data">
                  <thead>
                    <tr>
                      <th>Status</th>
                      <th>Count</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(data.statusCounts)
                      .sort((a, b) => b[1] - a[1])
                      .map(([status, count]) => (
                        <tr key={status}>
                          <td>{status}</td>
                          <td>{count}</td>
                        </tr>
                      ))}
                    {Object.keys(data.statusCounts).length === 0 ? (
                      <tr>
                        <td colSpan={2} className="muted">
                          No loans yet.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          ),
        },
        collectiblesByArea: {
          title: "Collectibles by area",
          body: (
            <div className="card dash-panel dash-wide">
              <h2>Collectibles by area</h2>
              <p className="muted" style={{ marginTop: 0 }}>
                Outstanding balance and today&apos;s collections per area
                (lending ops view from the old home).
              </p>
              <div className="table-wrap">
                <table className="data">
                  <thead>
                    <tr>
                      <th>Area</th>
                      <th>Loans</th>
                      <th className="money">Balance</th>
                      <th className="money">Daily target</th>
                      <th className="money">Collected today</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byArea.map((a) => (
                      <tr key={a.areaId}>
                        <td>{a.areaName}</td>
                        <td>{a.loanCount}</td>
                        <td className="money">₱{money(a.balance)}</td>
                        <td className="money">₱{money(a.dailyTarget)}</td>
                        <td className="money">₱{money(a.collectedToday)}</td>
                      </tr>
                    ))}
                    {data.byArea.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="muted">
                          No areas yet.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          ),
        },
      };
    return map;
  }, [data]);

  function onDragStart(id: DashWidgetId) {
    setDragging(id);
  }

  function onDragOver(e: DragEvent, overId: DashWidgetId) {
    e.preventDefault();
    if (!dragging || dragging === overId) return;
    setOrder((prev) => {
      const next = prev.filter((id) => id !== dragging);
      const idx = next.indexOf(overId);
      next.splice(idx, 0, dragging);
      return next;
    });
  }

  function onDragEnd() {
    setDragging(null);
  }

  function resetLayout() {
    setOrder(DEFAULT_DASH_ORDER);
  }

  return (
    <div className="stack">
      <div className="dash-toolbar">
        <p className="muted" style={{ margin: 0 }}>
          Drag cards to rearrange. Layout is saved in this browser.
        </p>
        <button type="button" className="btn btn-ghost" onClick={resetLayout}>
          Reset layout
        </button>
      </div>
      <div className="dash-grid">
        {order.map((id) => {
          const widget = widgets[id];
          const wide = id === "collectiblesByArea" || id === "statusBreakdown";
          return (
            <div
              key={id}
              className={`dash-slot${wide ? " is-wide" : ""}${
                dragging === id ? " is-dragging" : ""
              }`}
              draggable
              onDragStart={() => onDragStart(id)}
              onDragOver={(e) => onDragOver(e, id)}
              onDragEnd={onDragEnd}
            >
              <div className="dash-handle" title="Drag to move">
                ⋮⋮ {widget.title}
              </div>
              {widget.body}
            </div>
          );
        })}
      </div>
    </div>
  );
}
