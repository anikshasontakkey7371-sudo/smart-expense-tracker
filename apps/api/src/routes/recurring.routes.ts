import { Router } from 'express';
import { RecurringFrequency, TransactionType } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { AppError, asyncHandler } from '../utils/errors';
import { sendSuccess } from '../utils/response';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { executeRecurringRule } from '../services/recurring.service';

const router = Router();
router.use(requireAuth);

const recurringSchema = z.object({
  accountId: z.string().min(1),
  categoryId: z.string().nullable().optional(),
  type: z.nativeEnum(TransactionType),
  amount: z.number().positive(),
  currency: z.string().length(3).optional().default('INR'),
  description: z.string().min(1).max(200),
  frequency: z.nativeEnum(RecurringFrequency),
  nextRunAt: z.string(),
  isActive: z.boolean().optional().default(true),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const rules = await prisma.recurringRule.findMany({
      where: { userId: req.user!.id },
      include: {
        category: true,
        account: { select: { id: true, name: true, currency: true } },
      },
      orderBy: { nextRunAt: 'asc' },
    });

    return sendSuccess(
      res,
      rules.map((r) => ({ ...r, amount: Number(r.amount) }))
    );
  })
);

router.post(
  '/',
  validateBody(recurringSchema),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const { accountId, categoryId, type, amount, currency, description, frequency, nextRunAt, isActive } =
      req.body;

    const account = await prisma.account.findFirst({ where: { id: accountId, userId } });
    if (!account) throw new AppError('Account not found', 404, 'ACCOUNT_NOT_FOUND');

    const rule = await prisma.recurringRule.create({
      data: {
        userId,
        accountId,
        categoryId: categoryId || null,
        type,
        amount,
        currency: currency.toUpperCase(),
        description: description.trim(),
        frequency,
        nextRunAt: new Date(nextRunAt),
        isActive,
      },
      include: {
        category: true,
        account: { select: { id: true, name: true, currency: true } },
      },
    });

    return sendSuccess(res, { ...rule, amount: Number(rule.amount) }, 201);
  })
);

router.put(
  '/:id',
  validateBody(recurringSchema.partial()),
  asyncHandler(async (req, res) => {
    const existing = await prisma.recurringRule.findFirst({
      where: { id: String(req.params.id), userId: req.user!.id },
    });
    if (!existing) throw new AppError('Recurring rule not found', 404, 'NOT_FOUND');

    const updated = await prisma.recurringRule.update({
      where: { id: existing.id },
      data: {
        ...(req.body.accountId !== undefined ? { accountId: req.body.accountId } : {}),
        ...(req.body.categoryId !== undefined ? { categoryId: req.body.categoryId } : {}),
        ...(req.body.type !== undefined ? { type: req.body.type } : {}),
        ...(req.body.amount !== undefined ? { amount: req.body.amount } : {}),
        ...(req.body.currency !== undefined ? { currency: req.body.currency.toUpperCase() } : {}),
        ...(req.body.description !== undefined ? { description: req.body.description.trim() } : {}),
        ...(req.body.frequency !== undefined ? { frequency: req.body.frequency } : {}),
        ...(req.body.nextRunAt !== undefined ? { nextRunAt: new Date(req.body.nextRunAt) } : {}),
        ...(req.body.isActive !== undefined ? { isActive: req.body.isActive } : {}),
      },
      include: {
        category: true,
        account: { select: { id: true, name: true, currency: true } },
      },
    });

    return sendSuccess(res, { ...updated, amount: Number(updated.amount) });
  })
);

router.post(
  '/:id/run',
  asyncHandler(async (req, res) => {
    const existing = await prisma.recurringRule.findFirst({
      where: { id: String(req.params.id), userId: req.user!.id },
    });
    if (!existing) throw new AppError('Recurring rule not found', 404, 'NOT_FOUND');

    const tx = await executeRecurringRule(existing.id, new Date());
    return sendSuccess(res, tx);
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const existing = await prisma.recurringRule.findFirst({
      where: { id: String(req.params.id), userId: req.user!.id },
    });
    if (!existing) throw new AppError('Recurring rule not found', 404, 'NOT_FOUND');

    await prisma.recurringRule.delete({ where: { id: existing.id } });
    return sendSuccess(res, { deleted: true });
  })
);

export default router;
