import { parse } from 'csv-parse/sync';
import { TransactionType } from '@prisma/client';
import { suggestCategoryForUser } from './categorization.service';

export interface ParsedCsvRow {
  date: string;
  description: string;
  merchant?: string;
  amount: number;
  type: TransactionType;
  currency: string;
  suggestedCategoryId: string | null;
  suggestedCategoryName: string | null;
}

function parsePositiveNumber(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null;
  const cleaned = String(raw).replace(/[₹$€£,\s]/g, '').trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (Number.isNaN(num) || num === 0) return null;
  return Math.abs(num);
}

function parseDateValue(raw: unknown): string {
  if (!raw) return new Date().toISOString();
  const str = String(raw).trim();
  // Handle DD/MM/YYYY or DD-MM-YYYY
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    const parsed = new Date(Number(y), Number(m) - 1, Number(d));
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

export async function parseCsvBuffer(
  buffer: Buffer,
  userId: string,
  defaultCurrency = 'INR'
): Promise<ParsedCsvRow[]> {
  const content = buffer.toString('utf-8');
  const records = parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as Record<string, string>[];

  const rows: ParsedCsvRow[] = [];

  for (const record of records) {
    const lowerMap: Record<string, string> = {};
    for (const [k, v] of Object.entries(record)) {
      lowerMap[k.toLowerCase().trim()] = v;
    }

    const description =
      lowerMap['description'] ||
      lowerMap['narration'] ||
      lowerMap['particulars'] ||
      lowerMap['memo'] ||
      lowerMap['merchant'] ||
      'Imported Transaction';

    const merchant = lowerMap['merchant'] || undefined;
    const currency = (lowerMap['currency'] || defaultCurrency).toUpperCase();
    const date = parseDateValue(lowerMap['date'] || lowerMap['transaction date'] || lowerMap['txn date']);

    let amount: number | null = null;
    let type: TransactionType = TransactionType.EXPENSE;

    const debit = parsePositiveNumber(lowerMap['debit'] || lowerMap['withdrawal']);
    const credit = parsePositiveNumber(lowerMap['credit'] || lowerMap['deposit']);

    if (credit !== null) {
      amount = credit;
      type = TransactionType.INCOME;
    } else if (debit !== null) {
      amount = debit;
      type = TransactionType.EXPENSE;
    } else if (lowerMap['amount'] !== undefined) {
      const rawAmountStr = String(lowerMap['amount']).replace(/[₹$€£,\s]/g, '').trim();
      const rawNum = Number(rawAmountStr);
      if (!Number.isNaN(rawNum) && rawNum !== 0) {
        amount = Math.abs(rawNum);
        const typeStr = (lowerMap['type'] || '').toUpperCase();
        if (typeStr === 'INCOME' || typeStr === 'CREDIT' || typeStr === 'CR') {
          type = TransactionType.INCOME;
        } else if (typeStr === 'EXPENSE' || typeStr === 'DEBIT' || typeStr === 'DR') {
          type = TransactionType.EXPENSE;
        } else {
          type = rawNum > 0 && lowerMap['type'] ? TransactionType.INCOME : TransactionType.EXPENSE;
        }
      }
    }

    if (amount === null || amount <= 0) {
      continue;
    }

    const suggested = await suggestCategoryForUser(userId, description, merchant, type);

    rows.push({
      date,
      description,
      merchant,
      amount,
      type,
      currency,
      suggestedCategoryId: suggested?.id ?? null,
      suggestedCategoryName: suggested?.name ?? null,
    });
  }

  return rows;
}

export async function parseOcrReceiptText(
  text: string,
  userId: string,
  defaultCurrency = 'INR'
) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const merchant = lines[0] || 'Receipt Merchant';
  let amount = 0;

  // Look for total line first
  const totalRegex = /\b(?:grand\s*total|total|amount\s*paid|net\s*amount)\b[^\d]*([\d,]+(?:\.\d{1,2})?)/i;
  for (const line of lines) {
    const m = line.match(totalRegex);
    if (m && m[1]) {
      amount = Number(m[1].replace(/,/g, ''));
      break;
    }
  }

  // Fallback: largest currency-like number
  if (!amount) {
    const numbers = text.match(/\b\d{1,7}(?:,\d{3})*(?:\.\d{1,2})?\b/g) || [];
    const parsedNums = numbers.map((n) => Number(n.replace(/,/g, ''))).filter((n) => n > 0 && n < 10000000);
    if (parsedNums.length > 0) {
      amount = Math.max(...parsedNums);
    }
  }

  const dateMatch = text.match(/\b(\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{4})\b/);
  const date = dateMatch ? parseDateValue(dateMatch[1]) : new Date().toISOString();

  const description = `${merchant} Receipt`;
  const suggested = await suggestCategoryForUser(userId, description, merchant, TransactionType.EXPENSE);

  return {
    merchant,
    description,
    amount: amount || 0,
    currency: defaultCurrency,
    type: TransactionType.EXPENSE,
    date,
    suggestedCategoryId: suggested?.id ?? null,
    suggestedCategoryName: suggested?.name ?? null,
    rawText: text.slice(0, 1000),
  };
}
