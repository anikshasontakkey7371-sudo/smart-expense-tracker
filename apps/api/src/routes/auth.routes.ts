import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { AccountType, TransactionType } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { AppError, asyncHandler } from '../utils/errors';
import { sendSuccess } from '../utils/response';
import { clearAuthCookie, requireAuth, setAuthCookie, signToken } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();

const registerSchema = z.object({
  email: z.string().email(),
  name: z.string().min(2).max(80),
  password: z.string().min(6).max(128),
  defaultCurrency: z.string().length(3).optional().default('INR'),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const profileSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  defaultCurrency: z.string().length(3).optional(),
});

const DEFAULT_CATEGORIES: Array<{ name: string; type: TransactionType; color: string; icon: string }> = [
  { name: 'Food', type: TransactionType.EXPENSE, color: '#f97316', icon: 'utensils' },
  { name: 'Transport', type: TransactionType.EXPENSE, color: '#3b82f6', icon: 'car' },
  { name: 'Shopping', type: TransactionType.EXPENSE, color: '#ec4899', icon: 'shopping-bag' },
  { name: 'Housing', type: TransactionType.EXPENSE, color: '#8b5cf6', icon: 'home' },
  { name: 'Entertainment', type: TransactionType.EXPENSE, color: '#eab308', icon: 'film' },
  { name: 'Utilities', type: TransactionType.EXPENSE, color: '#06b6d4', icon: 'zap' },
  { name: 'Health', type: TransactionType.EXPENSE, color: '#10b981', icon: 'heart-pulse' },
  { name: 'Salary', type: TransactionType.INCOME, color: '#22c55e', icon: 'briefcase' },
  { name: 'Freelance', type: TransactionType.INCOME, color: '#14b8a6', icon: 'laptop' },
  { name: 'Investment', type: TransactionType.INCOME, color: '#6366f1', icon: 'trending-up' },
];

router.post(
  '/register',
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { email, name, password, defaultCurrency } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      throw new AppError('Email is already registered', 409, 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const currency = defaultCurrency.toUpperCase();

    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        name: name.trim(),
        passwordHash,
        defaultCurrency: currency,
        accounts: {
          create: [
            { name: 'Primary Bank', type: AccountType.BANK, currency, balance: 0, isDefault: true },
            { name: 'Cash', type: AccountType.CASH, currency, balance: 0, isDefault: false },
          ],
        },
        categories: {
          create: DEFAULT_CATEGORIES.map((c) => ({ ...c, isDefault: true })),
        },
      },
      select: {
        id: true,
        email: true,
        name: true,
        defaultCurrency: true,
        createdAt: true,
      },
    });

    const token = signToken({ userId: user.id, email: user.email });
    setAuthCookie(res, token);

    return sendSuccess(res, { user, token }, 201, 'Registration successful');
  })
);

router.post(
  '/login',
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!user) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const token = signToken({ userId: user.id, email: user.email });
    setAuthCookie(res, token);

    return sendSuccess(res, {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        defaultCurrency: user.defaultCurrency,
        createdAt: user.createdAt,
      },
      token,
    });
  })
);

router.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  return sendSuccess(res, { loggedOut: true });
});

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        name: true,
        defaultCurrency: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new AppError('User not found', 404, 'NOT_FOUND');
    }

    return sendSuccess(res, user);
  })
);

router.put(
  '/profile',
  requireAuth,
  validateBody(profileSchema),
  asyncHandler(async (req, res) => {
    const { name, defaultCurrency } = req.body;
    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        ...(name !== undefined ? { name: name.trim() } : {}),
        ...(defaultCurrency !== undefined ? { defaultCurrency: defaultCurrency.toUpperCase() } : {}),
      },
      select: {
        id: true,
        email: true,
        name: true,
        defaultCurrency: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return sendSuccess(res, updated, 200, 'Profile updated');
  })
);

export default router;
