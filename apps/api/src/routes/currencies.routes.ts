import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { asyncHandler } from '../utils/errors';
import { sendSuccess } from '../utils/response';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();
router.use(requireAuth);

const rateSchema = z.object({
  baseCurrency: z.string().length(3),
  targetCurrency: z.string().length(3),
  rate: z.number().positive(),
});

router.get(
  '/rates',
  asyncHandler(async (_req, res) => {
    const rates = await prisma.exchangeRate.findMany({
      orderBy: [{ baseCurrency: 'asc' }, { targetCurrency: 'asc' }],
    });
    return sendSuccess(
      res,
      rates.map((r) => ({ ...r, rate: Number(r.rate) }))
    );
  })
);

router.post(
  '/rates',
  validateBody(rateSchema),
  asyncHandler(async (req, res) => {
    const baseCurrency = req.body.baseCurrency.toUpperCase();
    const targetCurrency = req.body.targetCurrency.toUpperCase();
    const rate = req.body.rate;

    const saved = await prisma.exchangeRate.upsert({
      where: {
        baseCurrency_targetCurrency: { baseCurrency, targetCurrency },
      },
      update: { rate, effectiveDate: new Date() },
      create: { baseCurrency, targetCurrency, rate, effectiveDate: new Date() },
    });

    return sendSuccess(res, { ...saved, rate: Number(saved.rate) });
  })
);

export default router;
