import { Router } from 'express';
import { TransactionType } from '@prisma/client';
import { prisma } from '../utils/prisma';
import { asyncHandler } from '../utils/errors';
import { sendSuccess } from '../utils/response';
import { requireAuth } from '../middleware/auth';
import { getBudgetProgressList } from '../services/budget.service';

const router = Router();
router.use(requireAuth);

function parseDateRange(query: Record<string, any>) {
  const now = new Date();
  const startDate = query.startDate
    ? new Date(String(query.startDate))
    : new Date(now.getFullYear(), now.getMonth(), 1);
  const endDate = query.endDate
    ? new Date(String(query.endDate))
    : new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  return { startDate, endDate };
}

router.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const { startDate, endDate } = parseDateRange(req.query);

    const [user, incomeAgg, expenseAgg, txCount] = await Promise.all([
      prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { defaultCurrency: true } }),
      prisma.transaction.aggregate({
        where: { userId, type: TransactionType.INCOME, date: { gte: startDate, lte: endDate } },
        _sum: { baseAmount: true },
      }),
      prisma.transaction.aggregate({
        where: { userId, type: TransactionType.EXPENSE, date: { gte: startDate, lte: endDate } },
        _sum: { baseAmount: true },
      }),
      prisma.transaction.count({
        where: { userId, date: { gte: startDate, lte: endDate } },
      }),
    ]);

    const totalIncome = Number(incomeAgg._sum.baseAmount || 0);
    const totalExpenses = Number(expenseAgg._sum.baseAmount || 0);
    const netCashflow = Number((totalIncome - totalExpenses).toFixed(2));
    const savingsRate =
      totalIncome > 0 ? Number((((totalIncome - totalExpenses) / totalIncome) * 100).toFixed(1)) : 0;

    return sendSuccess(res, {
      currency: user.defaultCurrency,
      totalIncome,
      totalExpenses,
      netCashflow,
      savingsRate,
      transactionCount: txCount,
      period: { startDate, endDate },
    });
  })
);

router.get(
  '/cashflow',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const months = Math.min(12, Math.max(1, Number(req.query.months || 6)));
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);

    const transactions = await prisma.transaction.findMany({
      where: { userId, date: { gte: start } },
      select: { type: true, baseAmount: true, date: true },
      orderBy: { date: 'asc' },
    });

    const buckets = new Map<string, { period: string; income: number; expense: number; net: number }>();

    for (let i = 0; i < months; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
      buckets.set(key, { period: label, income: 0, expense: 0, net: 0 });
    }

    for (const tx of transactions) {
      const d = new Date(tx.date);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const bucket = buckets.get(key);
      if (!bucket) continue;

      const val = Number(tx.baseAmount);
      if (tx.type === TransactionType.INCOME) {
        bucket.income = Number((bucket.income + val).toFixed(2));
      } else {
        bucket.expense = Number((bucket.expense + val).toFixed(2));
      }
      bucket.net = Number((bucket.income - bucket.expense).toFixed(2));
    }

    return sendSuccess(res, Array.from(buckets.values()));
  })
);

router.get(
  '/categories',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const { startDate, endDate } = parseDateRange(req.query);
    const type = (req.query.type as TransactionType) || TransactionType.EXPENSE;

    const transactions = await prisma.transaction.findMany({
      where: { userId, type, date: { gte: startDate, lte: endDate } },
      include: { category: true },
    });

    const totals = new Map<
      string,
      { categoryId: string | null; name: string; color: string; amount: number; count: number }
    >();

    let grandTotal = 0;
    for (const tx of transactions) {
      const val = Number(tx.baseAmount);
      grandTotal += val;
      const key = tx.categoryId || 'uncategorized';
      const existing = totals.get(key) || {
        categoryId: tx.categoryId,
        name: tx.category?.name || 'Uncategorized',
        color: tx.category?.color || '#94a3b8',
        amount: 0,
        count: 0,
      };
      existing.amount = Number((existing.amount + val).toFixed(2));
      existing.count += 1;
      totals.set(key, existing);
    }

    const breakdown = Array.from(totals.values())
      .map((item) => ({
        ...item,
        percentage: grandTotal > 0 ? Number(((item.amount / grandTotal) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    return sendSuccess(res, { total: Number(grandTotal.toFixed(2)), breakdown });
  })
);

router.get(
  '/budgets',
  asyncHandler(async (req, res) => {
    const budgets = await getBudgetProgressList(req.user!.id);
    return sendSuccess(res, budgets);
  })
);

router.get(
  '/insights',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const now = new Date();
    const currentStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);

    const [currentExp, prevExp, budgets, topCat] = await Promise.all([
      prisma.transaction.aggregate({
        where: { userId, type: TransactionType.EXPENSE, date: { gte: currentStart } },
        _sum: { baseAmount: true },
      }),
      prisma.transaction.aggregate({
        where: { userId, type: TransactionType.EXPENSE, date: { gte: prevStart, lte: prevEnd } },
        _sum: { baseAmount: true },
      }),
      getBudgetProgressList(userId),
      prisma.transaction.groupBy({
        by: ['categoryId'],
        where: { userId, type: TransactionType.EXPENSE, date: { gte: currentStart } },
        _sum: { baseAmount: true },
        orderBy: { _sum: { baseAmount: 'desc' } },
        take: 1,
      }),
    ]);

    const insights: Array<{ type: 'info' | 'warning' | 'positive'; title: string; message: string }> = [];

    const currTotal = Number(currentExp._sum.baseAmount || 0);
    const prevTotal = Number(prevExp._sum.baseAmount || 0);
    if (prevTotal > 0) {
      const diffPct = Number((((currTotal - prevTotal) / prevTotal) * 100).toFixed(1));
      if (diffPct > 10) {
        insights.push({
          type: 'warning',
          title: 'Spending Up vs Last Month',
          message: `Your expenses this month are ${diffPct}% higher than last month.`,
        });
      } else if (diffPct < -5) {
        insights.push({
          type: 'positive',
          title: 'Great Spending Control',
          message: `You have spent ${Math.abs(diffPct)}% less than last month so far.`,
        });
      }
    }

    if (topCat.length > 0 && topCat[0].categoryId) {
      const cat = await prisma.category.findUnique({ where: { id: topCat[0].categoryId } });
      if (cat) {
        insights.push({
          type: 'info',
          title: `Top Category: ${cat.name}`,
          message: `${cat.name} accounts for ${Number(topCat[0]._sum.baseAmount || 0).toFixed(0)} in spending this month.`,
        });
      }
    }

    const exceeded = budgets.filter((b) => b.status === 'EXCEEDED');
    if (exceeded.length > 0) {
      insights.push({
        type: 'warning',
        title: `${exceeded.length} Budget(s) Exceeded`,
        message: `You exceeded ${exceeded.map((b) => b.name).join(', ')}.`,
      });
    }

    return sendSuccess(res, insights);
  })
);

export default router;
