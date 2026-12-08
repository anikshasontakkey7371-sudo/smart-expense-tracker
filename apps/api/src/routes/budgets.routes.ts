import { Router } from 'express';
import { BudgetPeriod } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { AppError, asyncHandler } from '../utils/errors';
import { sendSuccess } from '../utils/response';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { getBudgetProgressList } from '../services/budget.service';

const router = Router();
router.use(requireAuth);

const budgetSchema = z.object({
  categoryId: z.string().nullable().optional(),
  name: z.string().min(1).max(80),
  amount: z.number().positive(),
  currency: z.string().length(3).optional().default('INR'),
  period: z.nativeEnum(BudgetPeriod).default(BudgetPeriod.MONTHLY),
  startDate: z.string().optional(),
  alertThreshold: z.number().int().min(10).max(100).optional().default(80),
  isActive: z.boolean().optional().default(true),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const budgets = await getBudgetProgressList(req.user!.id);
    return sendSuccess(res, budgets);
  })
);

router.post(
  '/',
  validateBody(budgetSchema),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const { categoryId, name, amount, currency, period, startDate, alertThreshold, isActive } = req.body;

    if (categoryId) {
      const cat = await prisma.category.findFirst({ where: { id: categoryId, userId } });
      if (!cat) throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
    }

    const budget = await prisma.budget.create({
      data: {
        userId,
        categoryId: categoryId || null,
        name: name.trim(),
        amount,
        currency: currency.toUpperCase(),
        period,
        startDate: startDate ? new Date(startDate) : new Date(),
        alertThreshold,
        isActive,
      },
      include: { category: true },
    });

    return sendSuccess(res, { ...budget, amount: Number(budget.amount) }, 201);
  })
);

router.put(
  '/:id',
  validateBody(budgetSchema.partial()),
  asyncHandler(async (req, res) => {
    const existing = await prisma.budget.findFirst({
      where: { id: String(req.params.id), userId: req.user!.id },
    });
    if (!existing) throw new AppError('Budget not found', 404, 'NOT_FOUND');

    const updated = await prisma.budget.update({
      where: { id: existing.id },
      data: {
        ...(req.body.categoryId !== undefined ? { categoryId: req.body.categoryId } : {}),
        ...(req.body.name !== undefined ? { name: req.body.name.trim() } : {}),
        ...(req.body.amount !== undefined ? { amount: req.body.amount } : {}),
        ...(req.body.currency !== undefined ? { currency: req.body.currency.toUpperCase() } : {}),
        ...(req.body.period !== undefined ? { period: req.body.period } : {}),
        ...(req.body.alertThreshold !== undefined ? { alertThreshold: req.body.alertThreshold } : {}),
        ...(req.body.isActive !== undefined ? { isActive: req.body.isActive } : {}),
      },
      include: { category: true },
    });

    return sendSuccess(res, { ...updated, amount: Number(updated.amount) });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const existing = await prisma.budget.findFirst({
      where: { id: String(req.params.id), userId: req.user!.id },
    });
    if (!existing) throw new AppError('Budget not found', 404, 'NOT_FOUND');

    await prisma.budget.delete({ where: { id: existing.id } });
    return sendSuccess(res, { deleted: true });
  })
);

export default router;
