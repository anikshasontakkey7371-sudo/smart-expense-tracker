import { Router } from 'express';
import { Prisma, TransactionSource, TransactionType } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { AppError, asyncHandler } from '../utils/errors';
import { sendPaginated, sendSuccess } from '../utils/response';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { convertAmount } from '../services/currency.service';
import { suggestCategoryForUser } from '../services/categorization.service';
import { checkAndNotifyBudgets } from '../services/budget.service';

const router = Router();
router.use(requireAuth);

const createTransactionSchema = z.object({
  accountId: z.string().min(1),
  categoryId: z.string().nullable().optional(),
  type: z.nativeEnum(TransactionType),
  amount: z.number().positive('Amount must be greater than zero'),
  currency: z.string().length(3).optional(),
  description: z.string().min(1).max(200),
  merchant: z.string().max(100).nullable().optional(),
  date: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}/)),
  source: z.nativeEnum(TransactionSource).optional().default(TransactionSource.MANUAL),
  notes: z.string().max(500).nullable().optional(),
});

const updateTransactionSchema = createTransactionSchema.partial();

function serializeTransaction(tx: any) {
  return {
    ...tx,
    amount: Number(tx.amount),
    baseAmount: Number(tx.baseAmount),
    exchangeRate: Number(tx.exchangeRate),
  };
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const type = req.query.type as TransactionType | undefined;
    const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId : undefined;
    const accountId = typeof req.query.accountId === 'string' ? req.query.accountId : undefined;
    const startDate = typeof req.query.startDate === 'string' ? new Date(req.query.startDate) : undefined;
    const endDate = typeof req.query.endDate === 'string' ? new Date(req.query.endDate) : undefined;

    const where: Prisma.TransactionWhereInput = {
      userId: req.user!.id,
      ...(type ? { type } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(accountId ? { accountId } : {}),
      ...(startDate || endDate
        ? {
            date: {
              ...(startDate && !Number.isNaN(startDate.getTime()) ? { gte: startDate } : {}),
              ...(endDate && !Number.isNaN(endDate.getTime()) ? { lte: endDate } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { description: { contains: search, mode: 'insensitive' } },
              { merchant: { contains: search, mode: 'insensitive' } },
              { notes: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, items] = await Promise.all([
      prisma.transaction.count({ where }),
      prisma.transaction.findMany({
        where,
        include: {
          category: true,
          account: { select: { id: true, name: true, type: true, currency: true } },
        },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return sendPaginated(res, items.map(serializeTransaction), { page, limit, total });
  })
);

router.post(
  '/',
  validateBody(createTransactionSchema),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const { accountId, categoryId, type, amount, currency, description, merchant, date, source, notes } =
      req.body;

    const [user, account] = await Promise.all([
      prisma.user.findUniqueOrThrow({ where: { id: userId } }),
      prisma.account.findFirst({ where: { id: accountId, userId } }),
    ]);

    if (!account) {
      throw new AppError('Payment account not found', 404, 'ACCOUNT_NOT_FOUND');
    }

    let resolvedCategoryId: string | null = categoryId ?? null;
    if (resolvedCategoryId) {
      const cat = await prisma.category.findFirst({ where: { id: resolvedCategoryId, userId } });
      if (!cat) throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
    } else if (categoryId === undefined) {
      const suggested = await suggestCategoryForUser(userId, description, merchant, type);
      resolvedCategoryId = suggested?.id ?? null;
    }

    const txCurrency = (currency || account.currency || user.defaultCurrency).toUpperCase();
    const { baseAmount, exchangeRate } = await convertAmount(amount, txCurrency, user.defaultCurrency);

    const created = await prisma.transaction.create({
      data: {
        userId,
        accountId,
        categoryId: resolvedCategoryId,
        type,
        amount,
        currency: txCurrency,
        baseCurrency: user.defaultCurrency,
        baseAmount,
        exchangeRate,
        description: description.trim(),
        merchant: merchant?.trim() || null,
        date: new Date(date),
        source,
        notes: notes?.trim() || null,
      },
      include: {
        category: true,
        account: { select: { id: true, name: true, type: true, currency: true } },
      },
    });

    if (type === TransactionType.EXPENSE) {
      await checkAndNotifyBudgets(userId, resolvedCategoryId);
    }

    return sendSuccess(res, serializeTransaction(created), 201);
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const tx = await prisma.transaction.findFirst({
      where: { id: String(req.params.id), userId: req.user!.id },
      include: {
        category: true,
        account: { select: { id: true, name: true, type: true, currency: true } },
      },
    });
    if (!tx) throw new AppError('Transaction not found', 404, 'NOT_FOUND');
    return sendSuccess(res, serializeTransaction(tx));
  })
);

router.put(
  '/:id',
  validateBody(updateTransactionSchema),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const existing = await prisma.transaction.findFirst({
      where: { id: String(req.params.id), userId },
    });
    if (!existing) throw new AppError('Transaction not found', 404, 'NOT_FOUND');

    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });

    if (req.body.accountId) {
      const acc = await prisma.account.findFirst({ where: { id: req.body.accountId, userId } });
      if (!acc) throw new AppError('Payment account not found', 404, 'ACCOUNT_NOT_FOUND');
    }

    if (req.body.categoryId) {
      const cat = await prisma.category.findFirst({ where: { id: req.body.categoryId, userId } });
      if (!cat) throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
    }

    const nextAmount = req.body.amount !== undefined ? req.body.amount : Number(existing.amount);
    const nextCurrency = (req.body.currency || existing.currency).toUpperCase();
    const { baseAmount, exchangeRate } = await convertAmount(
      nextAmount,
      nextCurrency,
      existing.baseCurrency || user.defaultCurrency
    );

    const updated = await prisma.transaction.update({
      where: { id: existing.id },
      data: {
        ...(req.body.accountId !== undefined ? { accountId: req.body.accountId } : {}),
        ...(req.body.categoryId !== undefined ? { categoryId: req.body.categoryId } : {}),
        ...(req.body.type !== undefined ? { type: req.body.type } : {}),
        amount: nextAmount,
        currency: nextCurrency,
        baseAmount,
        exchangeRate,
        ...(req.body.description !== undefined ? { description: req.body.description.trim() } : {}),
        ...(req.body.merchant !== undefined ? { merchant: req.body.merchant?.trim() || null } : {}),
        ...(req.body.date !== undefined ? { date: new Date(req.body.date) } : {}),
        ...(req.body.notes !== undefined ? { notes: req.body.notes?.trim() || null } : {}),
      },
      include: {
        category: true,
        account: { select: { id: true, name: true, type: true, currency: true } },
      },
    });

    if (updated.type === TransactionType.EXPENSE) {
      await checkAndNotifyBudgets(userId, updated.categoryId);
    }

    return sendSuccess(res, serializeTransaction(updated));
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const existing = await prisma.transaction.findFirst({
      where: { id: String(req.params.id), userId: req.user!.id },
    });
    if (!existing) throw new AppError('Transaction not found', 404, 'NOT_FOUND');

    await prisma.transaction.delete({ where: { id: existing.id } });
    return sendSuccess(res, { deleted: true });
  })
);

export default router;
