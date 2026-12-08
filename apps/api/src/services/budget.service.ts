import { BudgetPeriod, NotificationType, TransactionType } from '@prisma/client';
import { prisma } from '../utils/prisma';

export function getPeriodBounds(period: BudgetPeriod, referenceDate = new Date()): { start: Date; end: Date } {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const day = referenceDate.getDate();

  if (period === BudgetPeriod.WEEKLY) {
    const dayOfWeek = referenceDate.getDay(); // 0 = Sun, 1 = Mon
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const start = new Date(year, month, day + diffToMonday, 0, 0, 0, 0);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59, 999);
    return { start, end };
  }

  const start = new Date(year, month, 1, 0, 0, 0, 0);
  const end = new Date(year, month + 1, 0, 23, 59, 59, 999);
  return { start, end };
}

export async function getBudgetProgressList(userId: string, referenceDate = new Date()) {
  const budgets = await prisma.budget.findMany({
    where: { userId, isActive: true },
    include: { category: true },
    orderBy: { createdAt: 'desc' },
  });

  const results = await Promise.all(
    budgets.map(async (b) => {
      const { start, end } = getPeriodBounds(b.period, referenceDate);
      const agg = await prisma.transaction.aggregate({
        where: {
          userId,
          type: TransactionType.EXPENSE,
          date: { gte: start, lte: end },
          ...(b.categoryId ? { categoryId: b.categoryId } : {}),
        },
        _sum: { baseAmount: true },
      });

      const spent = Number(agg._sum.baseAmount || 0);
      const limit = Number(b.amount);
      const percentage = limit > 0 ? Number(((spent / limit) * 100).toFixed(1)) : 0;
      const status = percentage >= 100 ? 'EXCEEDED' : percentage >= b.alertThreshold ? 'WARNING' : 'ON_TRACK';

      return {
        ...b,
        amount: limit,
        spent,
        remaining: Math.max(0, Number((limit - spent).toFixed(2))),
        percentage,
        status,
        periodStart: start,
        periodEnd: end,
      };
    })
  );

  return results;
}

export async function checkAndNotifyBudgets(userId: string, categoryId?: string | null) {
  const progressList = await getBudgetProgressList(userId);
  const relevant = progressList.filter(
    (b) => b.categoryId === null || (categoryId && b.categoryId === categoryId)
  );

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  for (const b of relevant) {
    if (b.percentage < b.alertThreshold) continue;

    const isExceeded = b.percentage >= 100;
    const title = isExceeded
      ? `Budget Exceeded: ${b.name}`
      : `Budget Alert (${b.percentage}%): ${b.name}`;

    const existingToday = await prisma.notification.findFirst({
      where: {
        userId,
        type: NotificationType.BUDGET_ALERT,
        title,
        createdAt: { gte: startOfDay },
      },
    });

    if (!existingToday) {
      await prisma.notification.create({
        data: {
          userId,
          type: NotificationType.BUDGET_ALERT,
          title,
          message: isExceeded
            ? `You have spent ${b.currency} ${b.spent.toFixed(2)} of your ${b.currency} ${b.amount.toFixed(2)} ${b.period.toLowerCase()} budget.`
            : `You have reached ${b.percentage}% of your ${b.period.toLowerCase()} budget (${b.currency} ${b.spent.toFixed(2)} / ${b.amount.toFixed(2)}).`,
          metadata: {
            budgetId: b.id,
            percentage: b.percentage,
            spent: b.spent,
            limit: b.amount,
          },
        },
      });
    }
  }
}
