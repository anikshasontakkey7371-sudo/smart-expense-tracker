import { Router } from 'express';
import { AccountType } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { AppError, asyncHandler } from '../utils/errors';
import { sendSuccess } from '../utils/response';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();
router.use(requireAuth);

const accountSchema = z.object({
  name: z.string().min(1).max(60),
  type: z.nativeEnum(AccountType).default(AccountType.BANK),
  currency: z.string().length(3).default('INR'),
  balance: z.number().default(0),
  isDefault: z.boolean().optional().default(false),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const accounts = await prisma.account.findMany({
      where: { userId: req.user!.id },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
    return sendSuccess(
      res,
      accounts.map((a) => ({ ...a, balance: Number(a.balance) }))
    );
  })
);

router.post(
  '/',
  validateBody(accountSchema),
  asyncHandler(async (req, res) => {
    const { name, type, currency, balance, isDefault } = req.body;
    if (isDefault) {
      await prisma.account.updateMany({
        where: { userId: req.user!.id },
        data: { isDefault: false },
      });
    }

    const account = await prisma.account.create({
      data: {
        userId: req.user!.id,
        name: name.trim(),
        type,
        currency: currency.toUpperCase(),
        balance,
        isDefault,
      },
    });

    return sendSuccess(res, { ...account, balance: Number(account.balance) }, 201);
  })
);

router.put(
  '/:id',
  validateBody(accountSchema.partial()),
  asyncHandler(async (req, res) => {
    const existing = await prisma.account.findFirst({
      where: { id: String(req.params.id), userId: req.user!.id },
    });
    if (!existing) throw new AppError('Account not found', 404, 'NOT_FOUND');

    if (req.body.isDefault) {
      await prisma.account.updateMany({
        where: { userId: req.user!.id },
        data: { isDefault: false },
      });
    }

    const updated = await prisma.account.update({
      where: { id: existing.id },
      data: {
        ...(req.body.name !== undefined ? { name: req.body.name.trim() } : {}),
        ...(req.body.type !== undefined ? { type: req.body.type } : {}),
        ...(req.body.currency !== undefined ? { currency: req.body.currency.toUpperCase() } : {}),
        ...(req.body.balance !== undefined ? { balance: req.body.balance } : {}),
        ...(req.body.isDefault !== undefined ? { isDefault: req.body.isDefault } : {}),
      },
    });

    return sendSuccess(res, { ...updated, balance: Number(updated.balance) });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const existing = await prisma.account.findFirst({
      where: { id: String(req.params.id), userId: req.user!.id },
    });
    if (!existing) throw new AppError('Account not found', 404, 'NOT_FOUND');

    await prisma.account.delete({ where: { id: existing.id } });
    return sendSuccess(res, { deleted: true });
  })
);

export default router;
