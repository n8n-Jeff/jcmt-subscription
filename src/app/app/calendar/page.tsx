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

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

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
      penalty: loan.penalty,
      transferredOut: loan.transferredOut,
      dueDate: loan.dueDate,
      clientName: loan.client.name,
    })),
  });

  const upcoming = cells
    .filter((c) => c.inMonth && c.counts.total > 0 && c.ymd >= today)
    .slice(0, 8);

  const todayMonth = Number(today.slice(5, 7));
  const todayYear = Number(today.slice(0, 4));

  return (
    <div className="stack cal-page">
      <div className="page-header cal-page-header">
        <div>
          <div className="hero-mark">Calendar</div>
          <h1>Loan calendar</h1>
          <p className="muted" style={{ margin: 0 }}>
            Open loans by maturity due date. Tap a day to open that due list.
          </p>
        </div>
      </div>

      <div className="cal-summary">
        <div className="cal-summary-item">
          <span className="cal-summary-label">Due this month</span>
          <strong className="cal-summary-value">{summary.dueCount}</strong>
        </div>
        <div className="cal-summary-item">
          <span className="cal-summary-label">Principal</span>
          <strong className="cal-summary-value">
            ₱{money(summary.duePrincipal)}
          </strong>
        </div>
        <div className="cal-summary-item">
          <span className="cal-summary-label">To collect</span>
          <strong className="cal-summary-value">
            ₱{money(summary.dueBalance)}
          </strong>
        </div>
        <div className="cal-summary-item">
          <span className="cal-summary-label">Past / over</span>
          <strong className="cal-summary-value">
            ₱{money(summary.pastPrincipal)}
          </strong>
        </div>
      </div>

      <div className="card cal-board">
        <div className="cal-toolbar">
          <h2 className="cal-month-title">{monthLabel}</h2>
          <div className="cal-month-nav" role="group" aria-label="Month">
            <Link
              className="cal-nav-btn"
              href={`/app/calendar?month=${prev.month}&year=${prev.year}`}
              aria-label="Previous month"
            >
              ‹
            </Link>
            <Link
              className="cal-nav-btn cal-nav-today"
              href={`/app/calendar?month=${todayMonth}&year=${todayYear}`}
            >
              Today
            </Link>
            <Link
              className="cal-nav-btn"
              href={`/app/calendar?month=${next.month}&year=${next.year}`}
              aria-label="Next month"
            >
              ›
            </Link>
          </div>
        </div>

        <div className="cal-weekdays">
          {WEEKDAYS.map((d, i) => (
            <div key={`${d}-${i}`} className="cal-weekday">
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
              hasDue ? "has-due" : "",
            ]
              .filter(Boolean)
              .join(" ");

            const dots = (
              <div className="cal-dots" aria-hidden>
                {cell.counts.overDue > 0 ? (
                  <span className="cal-dot over" />
                ) : null}
                {cell.counts.pastDue > 0 ? (
                  <span className="cal-dot past" />
                ) : null}
                {cell.counts.dueToday > 0 ? (
                  <span className="cal-dot due" />
                ) : null}
                {cell.counts.forDue > 0 ? (
                  <span className="cal-dot for" />
                ) : null}
                {cell.counts.active > 0 ? (
                  <span className="cal-dot active" />
                ) : null}
              </div>
            );

            const inner = (
              <>
                <span className="cal-day-num">{cell.day}</span>
                {hasDue ? (
                  <>
                    {dots}
                    <span className="cal-cell-meta">
                      {cell.counts.total} · ₱
                      {cell.counts.principal.toLocaleString("en-PH", {
                        maximumFractionDigits: 0,
                      })}
                    </span>
                  </>
                ) : (
                  dots
                )}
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
                    ? `${cell.counts.total} loan(s) · ${cell.counts.clientIds} client(s) due ${cell.ymd}`
                    : `No open dues on ${cell.ymd}`
                }
              >
                {inner}
              </Link>
            );
          })}
        </div>

        <div className="cal-legend">
          <span>
            <i className="cal-dot over" /> Overdue
          </span>
          <span>
            <i className="cal-dot past" /> Past due
          </span>
          <span>
            <i className="cal-dot due" /> Due today
          </span>
          <span>
            <i className="cal-dot for" /> For due
          </span>
          <span>
            <i className="cal-dot active" /> Active
          </span>
        </div>
      </div>

      <div className="card cal-upcoming">
        <h2>Upcoming in {monthLabel}</h2>
        {upcoming.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No upcoming open due dates left this month.
          </p>
        ) : (
          <ul className="cal-upcoming-list">
            {upcoming.map((c) => (
              <li key={c.ymd}>
                <Link href={`/app/loans?due=${c.ymd}`} className="cal-upcoming-row">
                  <time dateTime={c.ymd} className="cal-upcoming-date">
                    {new Date(`${c.ymd}T12:00:00`).toLocaleDateString("en-PH", {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                    })}
                  </time>
                  <span className="cal-upcoming-count">
                    {c.counts.total} loan{c.counts.total === 1 ? "" : "s"} ·{" "}
                    {c.counts.clientIds} client
                    {c.counts.clientIds === 1 ? "" : "s"}
                  </span>
                  <span className="cal-upcoming-money">
                    ₱{money(c.counts.balance)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
