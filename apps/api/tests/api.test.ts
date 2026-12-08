import { describe, expect, it, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { BudgetPeriod, RecurringFrequency, TransactionType } from '@prisma/client';
import { createApp } from '../src/app';
import { matchCategoryRuleName } from '../src/services/categorization.service';
import { computeNextRunAt } from '../src/services/recurring.service';
import { getPeriodBounds } from '../src/services/budget.service';
import { parseCsvBuffer, parseOcrReceiptText } from '../src/services/import.service';

vi.mock('../src/utils/prisma', () => ({
  prisma: {
    category: {
      findMany: vi.fn().mockResolvedValue([
        { id: 'cat-food', name: 'Food', type: 'EXPENSE' },
        { id: 'cat-transport', name: 'Transport', type: 'EXPENSE' },
        { id: 'cat-shopping', name: 'Shopping', type: 'EXPENSE' },
        { id: 'cat-salary', name: 'Salary', type: 'INCOME' },
      ]),
    },
    $disconnect: vi.fn(),
  },
}));

describe('Smart Expense Tracker API & Core Services', () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('GET /health returns 200 OK', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('GET /api/transactions rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/transactions');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('GET /api/unknown returns 404 JSON error', async () => {
    const res = await request(app).get('/api/nonexistent-route');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  describe('Automatic Categorization Rules', () => {
    it('matches common Indian & global merchants to categories', () => {
      expect(matchCategoryRuleName('Uber airport ride')?.categoryName).toBe('Transport');
      expect(matchCategoryRuleName('Swiggy dinner order')?.categoryName).toBe('Food');
      expect(matchCategoryRuleName('Amazon electronics')?.categoryName).toBe('Shopping');
      expect(matchCategoryRuleName('Monthly Apartment Rent')?.categoryName).toBe('Housing');
      expect(matchCategoryRuleName('Netflix subscription')?.categoryName).toBe('Entertainment');
      expect(matchCategoryRuleName('Electricity bill BESCOM')?.categoryName).toBe('Utilities');
      expect(matchCategoryRuleName('Monthly Salary Credit')?.categoryName).toBe('Salary');
    });

    it('returns null when no rule matches', () => {
      expect(matchCategoryRuleName('Random Unknown Transfer 12345')).toBeNull();
    });
  });

  describe('CSV & OCR Import Parsing', () => {
    it('parses CSV rows with positive amounts and INCOME/EXPENSE types', async () => {
      const csv = [
        'date,description,debit,credit,currency',
        '2026-12-01,Uber Ride,350,,INR',
        '2026-12-02,Monthly Salary,,95000,INR',
        '2026-12-03,Swiggy Order,499,,INR',
      ].join('\n');

      const rows = await parseCsvBuffer(Buffer.from(csv), 'user-1', 'INR');
      expect(rows).toHaveLength(3);
      expect(rows[0]).toMatchObject({
        amount: 350,
        type: TransactionType.EXPENSE,
        suggestedCategoryName: 'Transport',
      });
      expect(rows[1]).toMatchObject({
        amount: 95000,
        type: TransactionType.INCOME,
        suggestedCategoryName: 'Salary',
      });
      expect(rows[2]).toMatchObject({
        amount: 499,
        type: TransactionType.EXPENSE,
        suggestedCategoryName: 'Food',
      });
    });

    it('extracts merchant and amount from OCR receipt text', async () => {
      const receipt = `Zomato Kitchen\nDate: 2026-12-05\nSubtotal: 500\nGrand Total: 545.50`;
      const parsed = await parseOcrReceiptText(receipt, 'user-1', 'INR');
      expect(parsed.merchant).toBe('Zomato Kitchen');
      expect(parsed.amount).toBe(545.5);
      expect(parsed.suggestedCategoryName).toBe('Food');
    });
  });

  describe('Recurring & Budget Helpers', () => {
    it('computes nextRunAt accurately for DAILY, WEEKLY, MONTHLY, YEARLY', () => {
      const base = new Date(2026, 0, 15);
      expect(computeNextRunAt(base, RecurringFrequency.DAILY).getDate()).toBe(16);
      expect(computeNextRunAt(base, RecurringFrequency.WEEKLY).getDate()).toBe(22);
      expect(computeNextRunAt(base, RecurringFrequency.MONTHLY).getMonth()).toBe(1);
      expect(computeNextRunAt(base, RecurringFrequency.YEARLY).getFullYear()).toBe(2027);
    });

    it('computes monthly and weekly budget period bounds', () => {
      const ref = new Date(2026, 11, 8); // Dec 8, 2026
      const monthly = getPeriodBounds(BudgetPeriod.MONTHLY, ref);
      expect(monthly.start.getDate()).toBe(1);
      expect(monthly.end.getDate()).toBe(31);

      const weekly = getPeriodBounds(BudgetPeriod.WEEKLY, ref);
      expect(weekly.end.getTime()).toBeGreaterThan(weekly.start.getTime());
    });
  });
});
