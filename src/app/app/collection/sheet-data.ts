import { prisma } from "@/lib/prisma";
import {
  computeLoanFigures,
  parseDateOnly,
  statusCssKey,
  toYmd,
} from "@/domain/lending";

export async function loadCollectionSheetRows(
  organizationId: string,
  areaId: string,
  sheetDate: string
) {
  const sheetDay = parseDateOnly(sheetDate);
  const loans = await prisma.loan.findMany({
    where: { organizationId, areaId },
    include: {
      client: true,
      collections: {
        where: sheetDay ? { collectionDate: sheetDay } : { id: "__none__" },
      },
    },
    orderBy: { jcmtNo: "asc" },
  });

  const order = [
    "OVER DUE",
    "PAST DUE",
    "DUE TODAY",
    "FOR DUE",
    "ACTIVE",
    "FULLY PAID",
    "CANCELLED",
  ];

  return loans
    .map((loan) => {
      const live = computeLoanFigures({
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
        referenceDate: sheetDate,
      });
      return {
        id: loan.id,
        jcmtNo: loan.jcmtNo,
        clientName: loan.client.name,
        dueDate: toYmd(loan.dueDate),
        totalReceivable: live.totalReceivable,
        balance: live.balance,
        dailyPayment: live.dailyPayment,
        status: live.status,
        statusKey: statusCssKey(live.status),
        existingAmount: loan.collections[0]?.amount ?? 0,
        existingShortOver: loan.collections[0]?.shortOver ?? 0,
        collectorId: loan.collections[0]?.collectorId ?? null,
      };
    })
    .sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
}
