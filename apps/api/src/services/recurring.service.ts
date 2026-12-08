import { NotificationType, RecurringFrequency, TransactionSource, TransactionType } from '@prisma/client';
import { prisma } from '../utils/prisma';
import { convertAmount } from './currency.service';
import { checkAndNotifyBudgets } from './budget.service';

export function computeNextRunAt(from: Date, frequency: RecurringFrequency): Date {
  const next = new Date(from.getTime());
  switch (frequency) {
    case RecurringFrequency.DAILY:
      next.setDate(next.getDate() + 1);
      break;
    case RecurringFrequency.WEEKLY:
      next.setDate(next.getDate() + 7);
      break;
    case RecurringFrequency.MONTHLY:
      next.setMonth(next.getMonth() + 1);
      break;
    case RecurringFrequency.YEARLY:
      next.setFullYear(next.getFullYear() + 1);
      break;
  }
  return next;
}

export async function executeRecurringRule(ruleId: string, now = new Date()) {
  const rule = await prisma.recurringRule.findUnique({
    where: { id: ruleId },
    include: { user: true },
  });

  if (!rule || !rule.isActive) return null;

  const amountNum = Number(rule.amount);
  const { baseAmount, exchangeRate } = await convertAmount(
    amountNum,
    rule.currency,
    rule.user.defaultCurrency
  );

  const transaction = await prisma.transaction.create({
    data: {
      userId: rule.userId,
      accountId: rule.accountId,
      categoryId: rule.categoryId,
      recurringRuleId: rule.id,
      type: rule.type,
      amount: amountNum,
      currency: rule.currency,
      baseCurrency: rule.user.defaultCurrency,
      baseAmount,
      exchangeRate,
      description: rule.description,
      date: now,
      source: TransactionSource.RECURRING,
    },
  });

  const nextRunAt = computeNextRunAt(rule.nextRunAt > now ? now : rule.nextRunAt, rule.frequency);
  await prisma.recurringRule.update({
    where: { id: rule.id },
    data: {
      lastRunAt: now,
      nextRunAt,
    },
  });

  await prisma.notification.create({
    data: {
      userId: rule.userId,
      type: NotificationType.RECURRING,
      title: `Recurring ${rule.type === TransactionType.INCOME ? 'Income' : 'Expense'} Processed`,
      message: `${rule.description}: ${rule.currency} ${amountNum.toFixed(2)} recorded automatically.`,
      metadata: {
        recurringRuleId: rule.id,
        transactionId: transaction.id,
      },
    },
  });

  if (rule.type === TransactionType.EXPENSE) {
    await checkAndNotifyBudgets(rule.userId, rule.categoryId);
  }

  return transaction;
}

export async function processDueRecurringRules(now = new Date()): Promise<number> {
  const dueRules = await prisma.recurringRule.findMany({
    where: {
      isActive: true,
      nextRunAt: { lte: now },
    },
  });

  let processed = 0;
  for (const rule of dueRules) {
    await executeRecurringRule(rule.id, now);
    processed += 1;
  }

  return processed;
}
