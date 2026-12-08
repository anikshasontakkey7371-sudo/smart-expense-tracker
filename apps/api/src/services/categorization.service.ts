import { Category, TransactionType } from '@prisma/client';
import { prisma } from '../utils/prisma';

interface CategoryRule {
  categoryName: string;
  type: TransactionType;
  keywords: string[];
}

export const CATEGORIZATION_RULES: CategoryRule[] = [
  {
    categoryName: 'Transport',
    type: TransactionType.EXPENSE,
    keywords: ['uber', 'ola', 'rapido', 'metro', 'bus', 'train', 'fuel', 'petrol', 'diesel', 'parking', 'toll', 'flight', 'indigo', 'irctc', 'cab'],
  },
  {
    categoryName: 'Food',
    type: TransactionType.EXPENSE,
    keywords: ['zomato', 'swiggy', 'restaurant', 'cafe', 'coffee', 'starbucks', 'mcdonalds', 'dominos', 'pizza', 'biryani', 'grocery', 'bigbasket', 'blinkit', 'zepto', 'instamart', 'food', 'dining', 'bakery'],
  },
  {
    categoryName: 'Shopping',
    type: TransactionType.EXPENSE,
    keywords: ['amazon', 'flipkart', 'myntra', 'ajio', 'nykaa', 'mall', 'store', 'shopping', 'ikea', 'decathlon', 'meesho'],
  },
  {
    categoryName: 'Housing',
    type: TransactionType.EXPENSE,
    keywords: ['rent', 'landlord', 'maintenance', 'society', 'housing', 'mortgage', 'broker', 'nobroker'],
  },
  {
    categoryName: 'Entertainment',
    type: TransactionType.EXPENSE,
    keywords: ['netflix', 'spotify', 'prime', 'hotstar', 'youtube', 'bookmyshow', 'cinema', 'movie', 'game', 'playstation', 'xbox'],
  },
  {
    categoryName: 'Utilities',
    type: TransactionType.EXPENSE,
    keywords: ['electricity', 'water', 'gas', 'broadband', 'wifi', 'jio', 'airtel', 'recharge', 'bill', 'bescom', 'tata power', 'internet'],
  },
  {
    categoryName: 'Health',
    type: TransactionType.EXPENSE,
    keywords: ['pharmacy', 'apollo', 'medplus', 'hospital', 'doctor', 'clinic', '1mg', 'pharmeasy', 'gym', 'health', 'fitness'],
  },
  {
    categoryName: 'Salary',
    type: TransactionType.INCOME,
    keywords: ['salary', 'payroll', 'stipend', 'bonus', 'ctc', 'wages'],
  },
  {
    categoryName: 'Freelance',
    type: TransactionType.INCOME,
    keywords: ['freelance', 'consulting', 'upwork', 'fiverr', 'invoice', 'client'],
  },
  {
    categoryName: 'Investment',
    type: TransactionType.INCOME,
    keywords: ['dividend', 'interest', 'mutual fund', 'zerodha', 'groww', 'sip', 'stock'],
  },
];

export function matchCategoryRuleName(
  description: string,
  merchant?: string | null,
  type?: TransactionType
): { categoryName: string; type: TransactionType } | null {
  const haystack = `${description} ${merchant || ''}`.toLowerCase();

  for (const rule of CATEGORIZATION_RULES) {
    if (type && rule.type !== type) {
      continue;
    }
    if (rule.keywords.some((kw) => haystack.includes(kw))) {
      return { categoryName: rule.categoryName, type: rule.type };
    }
  }

  return null;
}

export async function suggestCategoryForUser(
  userId: string,
  description: string,
  merchant?: string | null,
  type?: TransactionType
): Promise<Category | null> {
  const match = matchCategoryRuleName(description, merchant, type);
  if (!match) {
    return null;
  }

  const categories = await prisma.category.findMany({
    where: {
      userId,
      ...(type ? { type } : {}),
    },
  });

  const exact = categories.find(
    (c) => c.name.toLowerCase() === match.categoryName.toLowerCase() && c.type === match.type
  );
  if (exact) return exact;

  // Fallback: if rule matched "Salary" (INCOME) and user has a category named "Income"
  if (match.categoryName === 'Salary') {
    const incomeCat = categories.find((c) => c.name.toLowerCase() === 'income');
    if (incomeCat) return incomeCat;
  }

  return null;
}
