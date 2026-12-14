import { expenseAccounts } from "@/domain/accounting";
import { isReadOnly, requireOrgUser } from "@/lib/auth";
import { manilaTodayYmd } from "@/domain/lending";
import { peso, ymd } from "@/lib/money";
import { prisma } from "@/lib/prisma";
import { BooksSubnav } from "@/components/BooksSubnav";
import { payBillAction, saveBillAction } from "../actions";

export default async function BillsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await requireOrgUser();
  const readOnly = isReadOnly(user);
  const { error } = await searchParams;
  const today = manilaTodayYmd();
  const [areas, bills] = await Promise.all([
    prisma.area.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: "asc" },
    }),
    prisma.bill.findMany({
      where: { organizationId: user.organizationId },
      include: { payments: true, area: true },
      orderBy: { billDate: "desc" },
      take: 100,
    }),
  ]);
  const expenses = expenseAccounts();

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <div className="hero-mark">Accounting</div>
          <h1>Bills</h1>
          <p className="muted" style={{ margin: 0 }}>
            Rent, wages, gasoline, and supplies. Entering a bill records the cost. Paying it takes cash.
          </p>
        </div>
      </div>
      <BooksSubnav pathname="/app/accounting/bills" />
      {error ? <p className="error">{error}</p> : null}

      {!readOnly ? (
        <div className="card">
          <h2>Enter bill</h2>
          <form action={saveBillAction} className="form-grid">
            <label className="field">
              Date
              <input name="billDate" type="date" defaultValue={today} required />
            </label>
            <label className="field">
              Payee
              <input name="payee" required placeholder="Building owner" />
            </label>
            <label className="field">
              Expense
              <select name="expenseCode" defaultValue="6400">
                {expenses.map((account) => (
                  <option key={account.code} value={account.code}>
                    {account.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Amount
              <input name="amount" type="number" step="0.01" required />
            </label>
            <label className="field">
              Area
              <select name="areaId" defaultValue="">
                <option value="">Whole shop</option>
                {areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Description
              <input name="description" required placeholder="December rent" />
            </label>
            <div style={{ alignSelf: "end" }}>
              <button className="btn btn-primary" type="submit">
                Save bill
              </button>
            </div>
          </form>
        </div>
      ) : null}

      <div className="card table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Date</th>
              <th>Payee</th>
              <th>Expense</th>
              <th>Area</th>
              <th className="money">Bill</th>
              <th className="money">Paid</th>
              <th>Pay</th>
            </tr>
          </thead>
          <tbody>
            {bills.length === 0 ? (
              <tr>
                <td colSpan={7}>No bills yet.</td>
              </tr>
            ) : null}
            {bills.map((bill) => {
              const paid = bill.payments.reduce((sum, row) => sum + row.amount, 0);
              const left = Math.max(0, bill.amount - paid);
              const expense = expenses.find((account) => account.code === bill.expenseCode);
              return (
                <tr key={bill.id}>
                  <td>{ymd(bill.billDate)}</td>
                  <td>
                    {bill.payee}
                    <div className="muted">{bill.description}</div>
                  </td>
                  <td>{expense?.name ?? bill.expenseCode}</td>
                  <td>{bill.area?.name ?? "—"}</td>
                  <td className="money">₱{peso(bill.amount)}</td>
                  <td className="money">₱{peso(paid)}</td>
                  <td>
                    {!readOnly && left > 0 ? (
                      <form action={payBillAction} className="actions">
                        <input type="hidden" name="billId" value={bill.id} />
                        <input name="paidDate" type="date" defaultValue={today} required />
                        <input
                          name="amount"
                          type="number"
                          step="0.01"
                          defaultValue={left.toFixed(2)}
                          required
                        />
                        <button className="btn" type="submit">
                          Pay
                        </button>
                      </form>
                    ) : (
                      <span className="muted">{left > 0 ? "Open" : "Paid"}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
