import Link from "next/link";
import { requireOrgUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { manilaTodayYmd } from "@/domain/lending";
import {
  buildLoanCalendar,
  parseCalendarMonth,
  shiftMonth,
} from "@/lib/calendar";

function money(n: number) {
  return n.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; year?: string }>;
}) {
  const user = await requireOrgUser();
  const params = await searchParams;
  const today = manilaTodayYmd();
  const { year, month } = parseCalendarMonth(params.month, params.year, today);
  const prev = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  const monthLabel = new Date(Date.UTC(year, month - 1, 1)).toLocaleString(
    "en-PH",
    { month: "long", year: "numeric", timeZone: "UTC" }
  );

  const loans = await prisma.loan.findMany({
    where: { organizationId: user.organizationId },
    include: { client: { select: { name: true } } },
  });

  const { cells, summary } = buildLoanCalendar({
    year,
    month,
    todayYmd: today,
    loans: loans.map((loan) => ({
      id: loan.id,
      jcmtNo: loan.jcmtNo,
      principal: loan.principal,
      termMonths: loan.termMonths,
      interestRate: loan.interestRate,
      additionalInterest: loan.additionalInterest,
      totalPayment: loan.totalPayment,
      shortOver: loan.shortOver,
      priorSystemFullyPaid: loan.priorSystemFullyPaid,
      dueDate: loan.dueDate,
      clientName: loan.client.name,
    })),
  });

  const upcoming = cells
    .filter((c) => c.inMonth && c.counts.total > 0 && c.ymd >= today)
    .slice(0, 8);

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="hero-mark">Calendar</div>
          <h1>Loan calendar</h1>
          <p className="muted" style={{ margin: 0 }}>
            Open loans by maturity due date (Manila). Use Previous / Next on the
            board to change months. Click a day to open that due list.
          </p>
        </div>
      </div>

      <div className="row">
        <div className="card" style={{ flex: 1 }}>
          <div className="muted">Due this month</div>
          <h2 style={{ margin: "0.25rem 0 0" }}>{summary.dueCount} loans</h2>
        </div>
        <div className="card" style={{ flex: 1 }}>
          <div className="muted">Due principal</div>
          <h2 style={{ margin: "0.25rem 0 0" }}>
            ₱{money(summary.duePrincipal)}
          </h2>
        </div>
        <div className="card" style={{ flex: 1 }}>
          <div className="muted">Still to collect</div>
          <h2 style={{ margin: "0.25rem 0 0" }}>
            ₱{money(summary.dueBalance)}
          </h2>
        </div>
        <div className="card" style={{ flex: 1 }}>
          <div className="muted">Past / over principal</div>
          <h2 style={{ margin: "0.25rem 0 0" }}>
            ₱{money(summary.pastPrincipal)}
          </h2>
        </div>
      </div>

      <div className="card cal-board">
        <div className="cal-toolbar">
          <div className="cal-month-nav">
            <Link
              className="btn"
              href={`/app/calendar?month=${prev.month}&year=${prev.year}`}
              aria-label="Previous month"
            >
              ← Previous
            </Link>
            <h2 className="cal-month-title">{monthLabel}</h2>
            <Link
              className="btn btn-primary"
              href={`/app/calendar?month=${next.month}&year=${next.year}`}
              aria-label="Next month"
            >
              Next →
            </Link>
            <Link
              className="btn"
              href={`/app/calendar?month=${Number(today.slice(5, 7))}&year=${Number(today.slice(0, 4))}`}
            >
              Today
            </Link>
          </div>
          <p className="muted" style={{ margin: 0, fontSize: "0.85rem" }}>
            Badge = loans due that day · chip counts use live status
          </p>
        </div>

        <div className="cal-weekdays">
          {WEEKDAYS.map((d) => (
            <div key={d} className="cal-weekday">
              {d}
            </div>
          ))}
        </div>

        <div className="cal-grid">
          {cells.map((cell) => {
            const hasDue = cell.inMonth && cell.counts.total > 0;
            const className = [
              "cal-cell",
              cell.inMonth ? "" : "is-outside",
              cell.isToday ? "is-today" : "",
              cell.highlight ? `hl-${cell.highlight}` : "",
              hasDue ? "has-due" : "",
            ]
              .filter(Boolean)
              .join(" ");

            const inner = (
              <>
                <div className="cal-cell-top">
                  <span className="cal-day-num">{cell.day}</span>
                  {hasDue ? (
                    <span className="cal-badge">{cell.counts.total}</span>
                  ) : null}
                </div>
                {hasDue ? (
                  <div className="cal-cell-body">
                    <div className="cal-amount">
                      ₱
                      {cell.counts.principal.toLocaleString("en-PH", {
                        maximumFractionDigits: 0,
                      })}
                    </div>
                    <div className="cal-clients muted">
                      {cell.counts.clientIds} client
                      {cell.counts.clientIds === 1 ? "" : "s"}
                    </div>
                    <div className="cal-chips">
                      {cell.counts.overDue > 0 ? (
                        <span className="cal-chip over">
                          OD {cell.counts.overDue}
                        </span>
                      ) : null}
                      {cell.counts.pastDue > 0 ? (
                        <span className="cal-chip past">
                          PD {cell.counts.pastDue}
                        </span>
                      ) : null}
                      {cell.counts.dueToday > 0 ? (
                        <span className="cal-chip today">
                          DT {cell.counts.dueToday}
                        </span>
                      ) : null}
                      {cell.counts.forDue > 0 ? (
                        <span className="cal-chip for">
                          FD {cell.counts.forDue}
                        </span>
                      ) : null}
                      {cell.counts.active > 0 ? (
                        <span className="cal-chip active">
                          A {cell.counts.active}
                        </span>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </>
            );

            if (!cell.inMonth) {
              return (
                <div key={`${cell.ymd}-out`} className={className}>
                  {inner}
                </div>
              );
            }

            return (
              <Link
                key={cell.ymd}
                href={`/app/loans?due=${cell.ymd}`}
                className={className}
                title={
                  hasDue
                    ? `${cell.counts.total} loan(s) / ${cell.counts.clientIds} client(s) due ${cell.ymd}`
                    : `No open dues on ${cell.ymd}`
                }
              >
                {inner}
              </Link>
            );
          })}
        </div>
      </div>

      <div className="card">
        <h2>Upcoming dues (this month)</h2>
        {upcoming.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No upcoming open due dates left in {monthLabel}.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Loans</th>
                  <th>Clients</th>
                  <th className="money">Principal</th>
                  <th className="money">Balance</th>
                </tr>
              </thead>
              <tbody>
                {upcoming.map((c) => (
                  <tr key={c.ymd}>
                    <td>
                      <Link
                        href={`/app/loans?due=${c.ymd}`}
                        style={{
                          color: "var(--primary-teal)",
                          fontWeight: 650,
                        }}
                      >
                        {c.ymd}
                      </Link>
                    </td>
                    <td>{c.counts.total}</td>
                    <td>{c.counts.clientIds}</td>
                    <td className="money">₱{money(c.counts.principal)}</td>
                    <td className="money">₱{money(c.counts.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
