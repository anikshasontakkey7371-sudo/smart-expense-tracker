import { PrismaClient, TransactionType, TransactionSource, AccountType, BudgetPeriod, RecurringFrequency, NotificationType } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const DEFAULT_RATES: Array<{ baseCurrency: string; targetCurrency: string; rate: number }> = [
  { baseCurrency: 'INR', targetCurrency: 'INR', rate: 1 },
  { baseCurrency: 'USD', targetCurrency: 'INR', rate: 84.5 },
  { baseCurrency: 'EUR', targetCurrency: 'INR', rate: 91.2 },
  { baseCurrency: 'GBP', targetCurrency: 'INR', rate: 107.4 },
  { baseCurrency: 'AED', targetCurrency: 'INR', rate: 23.0 },
  { baseCurrency: 'SGD', targetCurrency: 'INR', rate: 63.1 },
  { baseCurrency: 'JPY', targetCurrency: 'INR', rate: 0.56 },
  { baseCurrency: 'INR', targetCurrency: 'USD', rate: 0.011834 },
  { baseCurrency: 'INR', targetCurrency: 'EUR', rate: 0.010965 },
  { baseCurrency: 'INR', targetCurrency: 'GBP', rate: 0.009311 },
];

async function main() {
  console.log('Seeding Smart Expense Tracker database...');

  for (const r of DEFAULT_RATES) {
    await prisma.exchangeRate.upsert({
      where: {
        baseCurrency_targetCurrency: {
          baseCurrency: r.baseCurrency,
          targetCurrency: r.targetCurrency,
        },
      },
      update: { rate: r.rate, effectiveDate: new Date() },
      create: {
        baseCurrency: r.baseCurrency,
        targetCurrency: r.targetCurrency,
        rate: r.rate,
        effectiveDate: new Date(),
      },
    });
  }

  const demoEmail = 'demo@smartexpense.in';
  let user = await prisma.user.findUnique({ where: { email: demoEmail } });

  if (!user) {
    const passwordHash = await bcrypt.hash('Demo@1234', 10);
    user = await prisma.user.create({
      data: {
        email: demoEmail,
        name: 'Aarav Sharma',
        passwordHash,
        defaultCurrency: 'INR',
      },
    });
  }

  const existingAccounts = await prisma.account.count({ where: { userId: user.id } });
  if (existingAccounts === 0) {
    await prisma.account.createMany({
      data: [
        { userId: user.id, name: 'HDFC Savings', type: AccountType.BANK, currency: 'INR', balance: 145000, isDefault: true },
        { userId: user.id, name: 'UPI Wallet', type: AccountType.UPI, currency: 'INR', balance: 12500, isDefault: false },
        { userId: user.id, name: 'ICICI Credit Card', type: AccountType.CREDIT_CARD, currency: 'INR', balance: 0, isDefault: false },
        { userId: user.id, name: 'Cash', type: AccountType.CASH, currency: 'INR', balance: 4500, isDefault: false },
      ],
    });
  }

  const existingCategories = await prisma.category.count({ where: { userId: user.id } });
  if (existingCategories === 0) {
    await prisma.category.createMany({
      data: [
        { userId: user.id, name: 'Food', type: TransactionType.EXPENSE, color: '#f97316', icon: 'utensils', isDefault: true },
        { userId: user.id, name: 'Transport', type: TransactionType.EXPENSE, color: '#3b82f6', icon: 'car', isDefault: true },
        { userId: user.id, name: 'Shopping', type: TransactionType.EXPENSE, color: '#ec4899', icon: 'shopping-bag', isDefault: true },
        { userId: user.id, name: 'Housing', type: TransactionType.EXPENSE, color: '#8b5cf6', icon: 'home', isDefault: true },
        { userId: user.id, name: 'Entertainment', type: TransactionType.EXPENSE, color: '#eab308', icon: 'film', isDefault: true },
        { userId: user.id, name: 'Utilities', type: TransactionType.EXPENSE, color: '#06b6d4', icon: 'zap', isDefault: true },
        { userId: user.id, name: 'Health', type: TransactionType.EXPENSE, color: '#10b981', icon: 'heart-pulse', isDefault: true },
        { userId: user.id, name: 'Salary', type: TransactionType.INCOME, color: '#22c55e', icon: 'briefcase', isDefault: true },
        { userId: user.id, name: 'Freelance', type: TransactionType.INCOME, color: '#14b8a6', icon: 'laptop', isDefault: true },
        { userId: user.id, name: 'Investment', type: TransactionType.INCOME, color: '#6366f1', icon: 'trending-up', isDefault: true },
      ],
    });
  }

  const accounts = await prisma.account.findMany({ where: { userId: user.id } });
  const categories = await prisma.category.findMany({ where: { userId: user.id } });
  const bank = accounts.find((a) => a.name === 'HDFC Savings') ?? accounts[0];
  const upi = accounts.find((a) => a.name === 'UPI Wallet') ?? accounts[0];
  const card = accounts.find((a) => a.name === 'ICICI Credit Card') ?? accounts[0];

  const catMap = new Map(categories.map((c) => [`${c.name}:${c.type}`, c.id]));

  const existingTx = await prisma.transaction.count({ where: { userId: user.id } });
  if (existingTx === 0) {
    const now = new Date();
    const daysAgo = (d: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - d, 10, 0, 0);

    await prisma.transaction.createMany({
      data: [
        {
          userId: user.id,
          accountId: bank.id,
          categoryId: catMap.get('Salary:INCOME'),
          type: TransactionType.INCOME,
          amount: 95000,
          currency: 'INR',
          baseCurrency: 'INR',
          baseAmount: 95000,
          exchangeRate: 1,
          description: 'Monthly Salary Credit',
          merchant: 'TechCorp India',
          date: daysAgo(25),
          source: TransactionSource.MANUAL,
        },
        {
          userId: user.id,
          accountId: bank.id,
          categoryId: catMap.get('Freelance:INCOME'),
          type: TransactionType.INCOME,
          amount: 250,
          currency: 'USD',
          baseCurrency: 'INR',
          baseAmount: 21125,
          exchangeRate: 84.5,
          description: 'UI Consulting Invoice',
          merchant: 'Remote Client',
          date: daysAgo(14),
          source: TransactionSource.MANUAL,
        },
        {
          userId: user.id,
          accountId: bank.id,
          categoryId: catMap.get('Housing:EXPENSE'),
          type: TransactionType.EXPENSE,
          amount: 22000,
          currency: 'INR',
          baseCurrency: 'INR',
          baseAmount: 22000,
          exchangeRate: 1,
          description: 'Apartment Rent',
          merchant: 'Prestige Estates',
          date: daysAgo(22),
          source: TransactionSource.RECURRING,
        },
        {
          userId: user.id,
          accountId: upi.id,
          categoryId: catMap.get('Food:EXPENSE'),
          type: TransactionType.EXPENSE,
          amount: 640,
          currency: 'INR',
          baseCurrency: 'INR',
          baseAmount: 640,
          exchangeRate: 1,
          description: 'Swiggy Dinner Order',
          merchant: 'Swiggy',
          date: daysAgo(4),
          source: TransactionSource.MANUAL,
        },
        {
          userId: user.id,
          accountId: upi.id,
          categoryId: catMap.get('Transport:EXPENSE'),
          type: TransactionType.EXPENSE,
          amount: 320,
          currency: 'INR',
          baseCurrency: 'INR',
          baseAmount: 320,
          exchangeRate: 1,
          description: 'Uber Airport Ride',
          merchant: 'Uber',
          date: daysAgo(3),
          source: TransactionSource.MANUAL,
        },
        {
          userId: user.id,
          accountId: card.id,
          categoryId: catMap.get('Shopping:EXPENSE'),
          type: TransactionType.EXPENSE,
          amount: 3499,
          currency: 'INR',
          baseCurrency: 'INR',
          baseAmount: 3499,
          exchangeRate: 1,
          description: 'Amazon Electronics Purchase',
          merchant: 'Amazon',
          date: daysAgo(6),
          source: TransactionSource.MANUAL,
        },
        {
          userId: user.id,
          accountId: bank.id,
          categoryId: catMap.get('Utilities:EXPENSE'),
          type: TransactionType.EXPENSE,
          amount: 1850,
          currency: 'INR',
          baseCurrency: 'INR',
          baseAmount: 1850,
          exchangeRate: 1,
          description: 'Electricity Bill BESCOM',
          merchant: 'BESCOM',
          date: daysAgo(8),
          source: TransactionSource.MANUAL,
        },
        {
          userId: user.id,
          accountId: card.id,
          categoryId: catMap.get('Entertainment:EXPENSE'),
          type: TransactionType.EXPENSE,
          amount: 649,
          currency: 'INR',
          baseCurrency: 'INR',
          baseAmount: 649,
          exchangeRate: 1,
          description: 'Netflix Subscription',
          merchant: 'Netflix',
          date: daysAgo(10),
          source: TransactionSource.RECURRING,
        },
      ],
    });
  }

  const existingBudgets = await prisma.budget.count({ where: { userId: user.id } });
  if (existingBudgets === 0) {
    const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    await prisma.budget.createMany({
      data: [
        {
          userId: user.id,
          categoryId: catMap.get('Food:EXPENSE'),
          name: 'Monthly Food Budget',
          amount: 8000,
          currency: 'INR',
          period: BudgetPeriod.MONTHLY,
          startDate: startOfMonth,
          alertThreshold: 80,
        },
        {
          userId: user.id,
          categoryId: catMap.get('Shopping:EXPENSE'),
          name: 'Monthly Shopping Budget',
          amount: 5000,
          currency: 'INR',
          period: BudgetPeriod.MONTHLY,
          startDate: startOfMonth,
          alertThreshold: 80,
        },
        {
          userId: user.id,
          categoryId: null,
          name: 'Overall Monthly Spending Limit',
          amount: 45000,
          currency: 'INR',
          period: BudgetPeriod.MONTHLY,
          startDate: startOfMonth,
          alertThreshold: 85,
        },
      ],
    });
  }

  const existingRecurring = await prisma.recurringRule.count({ where: { userId: user.id } });
  if (existingRecurring === 0) {
    const nextMonth = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1);
    await prisma.recurringRule.createMany({
      data: [
        {
          userId: user.id,
          accountId: bank.id,
          categoryId: catMap.get('Housing:EXPENSE'),
          type: TransactionType.EXPENSE,
          amount: 22000,
          currency: 'INR',
          description: 'Apartment Rent',
          frequency: RecurringFrequency.MONTHLY,
          nextRunAt: nextMonth,
          isActive: true,
        },
        {
          userId: user.id,
          accountId: card.id,
          categoryId: catMap.get('Entertainment:EXPENSE'),
          type: TransactionType.EXPENSE,
          amount: 649,
          currency: 'INR',
          description: 'Netflix Subscription',
          frequency: RecurringFrequency.MONTHLY,
          nextRunAt: nextMonth,
          isActive: true,
        },
        {
          userId: user.id,
          accountId: bank.id,
          categoryId: catMap.get('Salary:INCOME'),
          type: TransactionType.INCOME,
          amount: 95000,
          currency: 'INR',
          description: 'Monthly Salary Credit',
          frequency: RecurringFrequency.MONTHLY,
          nextRunAt: nextMonth,
          isActive: true,
        },
      ],
    });
  }

  const existingNotifs = await prisma.notification.count({ where: { userId: user.id } });
  if (existingNotifs === 0) {
    await prisma.notification.create({
      data: {
        userId: user.id,
        type: NotificationType.INSIGHT,
        title: 'Welcome to Smart Expense Tracker',
        message: 'Your demo account is seeded with sample INR and USD transactions, budgets, and recurring rules.',
        isRead: false,
      },
    });
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
