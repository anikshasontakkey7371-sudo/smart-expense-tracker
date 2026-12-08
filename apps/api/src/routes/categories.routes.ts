import { Router } from 'express';
import { TransactionType } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { AppError, asyncHandler } from '../utils/errors';
import { sendSuccess } from '../utils/response';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { suggestCategoryForUser } from '../services/categorization.service';

const router = Router();
router.use(requireAuth);

const categorySchema = z.object({
  name: z.string().min(1).max(50),
  type: z.nativeEnum(TransactionType),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default('#6366f1'),
  icon: z.string().min(1).max(30).optional().default('tag'),
});

const suggestSchema = z.object({
  description: z.string().min(1),
  merchant: z.string().optional().nullable(),
  type: z.nativeEnum(TransactionType).optional(),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const type = req.query.type as TransactionType | undefined;
    const categories = await prisma.category.findMany({
      where: {
        userId: req.user!.id,
        ...(type ? { type } : {}),
      },
      orderBy: [{ type: 'asc' }, { name: 'asc' }],
    });
    return sendSuccess(res, categories);
  })
);

router.post(
  '/suggest',
  validateBody(suggestSchema),
  asyncHandler(async (req, res) => {
    const { description, merchant, type } = req.body;
    const category = await suggestCategoryForUser(req.user!.id, description, merchant, type);
    return sendSuccess(res, { suggestedCategory: category });
  })
);

router.post(
  '/',
  validateBody(categorySchema),
  asyncHandler(async (req, res) => {
    const { name, type, color, icon } = req.body;
    const category = await prisma.category.create({
      data: {
        userId: req.user!.id,
        name: name.trim(),
        type,
        color,
        icon,
      },
    });
    return sendSuccess(res, category, 201);
  })
);

router.put(
  '/:id',
  validateBody(categorySchema.partial()),
  asyncHandler(async (req, res) => {
    const existing = await prisma.category.findFirst({
      where: { id: String(req.params.id), userId: req.user!.id },
    });
    if (!existing) throw new AppError('Category not found', 404, 'NOT_FOUND');

    const updated = await prisma.category.update({
      where: { id: existing.id },
      data: {
        ...(req.body.name !== undefined ? { name: req.body.name.trim() } : {}),
        ...(req.body.type !== undefined ? { type: req.body.type } : {}),
        ...(req.body.color !== undefined ? { color: req.body.color } : {}),
        ...(req.body.icon !== undefined ? { icon: req.body.icon } : {}),
      },
    });
    return sendSuccess(res, updated);
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const existing = await prisma.category.findFirst({
      where: { id: String(req.params.id), userId: req.user!.id },
    });
    if (!existing) throw new AppError('Category not found', 404, 'NOT_FOUND');

    await prisma.category.delete({ where: { id: existing.id } });
    return sendSuccess(res, { deleted: true });
  })
);

export default router;
