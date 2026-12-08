import { prisma } from '../utils/prisma';

const FALLBACK_INR_RATES: Record<string, number> = {
  INR: 1,
  USD: 84.5,
  EUR: 91.2,
  GBP: 107.4,
  AED: 23.0,
  SGD: 63.1,
  JPY: 0.56,
  CAD: 61.5,
  AUD: 55.2,
};

export async function getExchangeRate(fromCurrency: string, toCurrency: string): Promise<number> {
  const from = fromCurrency.toUpperCase();
  const to = toCurrency.toUpperCase();

  if (from === to) {
    return 1;
  }

  const direct = await prisma.exchangeRate.findUnique({
    where: {
      baseCurrency_targetCurrency: {
        baseCurrency: from,
        targetCurrency: to,
      },
    },
  });

  if (direct) {
    return Number(direct.rate);
  }

  const inverse = await prisma.exchangeRate.findUnique({
    where: {
      baseCurrency_targetCurrency: {
        baseCurrency: to,
        targetCurrency: from,
      },
    },
  });

  if (inverse && Number(inverse.rate) > 0) {
    return Number((1 / Number(inverse.rate)).toFixed(6));
  }

  const fromInr = FALLBACK_INR_RATES[from];
  const toInr = FALLBACK_INR_RATES[to];
  if (fromInr && toInr) {
    return Number((fromInr / toInr).toFixed(6));
  }

  return 1;
}

export async function convertAmount(
  amount: number,
  fromCurrency: string,
  toCurrency: string
): Promise<{ baseAmount: number; exchangeRate: number }> {
  const exchangeRate = await getExchangeRate(fromCurrency, toCurrency);
  const baseAmount = Number((amount * exchangeRate).toFixed(2));
  return { baseAmount, exchangeRate };
}
