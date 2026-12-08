import { Router } from 'express';
import multer from 'multer';
import { TransactionSource } from '@prisma/client';
import { prisma } from '../utils/prisma';
import { AppError, asyncHandler } from '../utils/errors';
import { sendSuccess } from '../utils/response';
import { requireAuth } from '../middleware/auth';
import { parseCsvBuffer, parseOcrReceiptText } from '../services/import.service';
import { convertAmount } from '../services/currency.service';
import { checkAndNotifyBudgets } from '../services/budget.service';

const router = Router();
router.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

router.post(
  '/csv',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });

    let buffer: Buffer | undefined = req.file?.buffer;
    if (!buffer && typeof req.body?.csvText === 'string') {
      buffer = Buffer.from(req.body.csvText, 'utf-8');
    }

    if (!buffer) {
      throw new AppError('CSV file or csvText is required', 400, 'MISSING_FILE');
    }

    const parsedRows = await parseCsvBuffer(buffer, userId, user.defaultCurrency);
    const previewOnly = req.query.preview === 'true' || req.body?.preview === true || req.body?.preview === 'true';

    if (previewOnly) {
      return sendSuccess(res, { count: parsedRows.length, rows: parsedRows });
    }

    let accountId = req.body?.accountId as string | undefined;
    if (!accountId) {
      const defaultAcc = await prisma.account.findFirst({
        where: { userId },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
      });
      if (!defaultAcc) throw new AppError('No payment account found for user', 400, 'NO_ACCOUNT');
      accountId = defaultAcc.id;
    }

    const createdIds: string[] = [];
    for (const row of parsedRows) {
      const { baseAmount, exchangeRate } = await convertAmount(
        row.amount,
        row.currency,
        user.defaultCurrency
      );

      const tx = await prisma.transaction.create({
        data: {
          userId,
          accountId,
          categoryId: row.suggestedCategoryId,
          type: row.type,
          amount: row.amount,
          currency: row.currency,
          baseCurrency: user.defaultCurrency,
          baseAmount,
          exchangeRate,
          description: row.description,
          merchant: row.merchant || null,
          date: new Date(row.date),
          source: TransactionSource.CSV,
        },
      });
      createdIds.push(tx.id);
    }

    await checkAndNotifyBudgets(userId, null);

    return sendSuccess(
      res,
      {
        importedCount: createdIds.length,
        transactionIds: createdIds,
        rows: parsedRows,
      },
      201,
      `Imported ${createdIds.length} transactions from CSV`
    );
  })
);

router.post(
  '/ocr',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });

    let receiptText = typeof req.body?.text === 'string' ? req.body.text : '';
    if (!receiptText && req.file) {
      // If text/plain or similar, read directly; for binary images, extract printable strings or fallback to filename hint
      const asUtf8 = req.file.buffer.toString('utf-8');
      const printableRatio = (asUtf8.match(/[\x20-\x7E\r\n]/g)?.length || 0) / Math.max(1, asUtf8.length);
      receiptText =
        printableRatio > 0.75
          ? asUtf8
          : `${req.file.originalname.replace(/\.[^.]+$/, '')}\nTotal: 0`;
    }

    if (!receiptText.trim()) {
      throw new AppError('Receipt image or text is required', 400, 'MISSING_RECEIPT');
    }

    const parsed = await parseOcrReceiptText(receiptText, userId, user.defaultCurrency);
    return sendSuccess(res, parsed);
  })
);

export default router;
