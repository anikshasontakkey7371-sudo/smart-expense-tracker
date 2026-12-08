import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { env } from './utils/env';
import { errorHandler } from './utils/errors';

import authRoutes from './routes/auth.routes';
import accountsRoutes from './routes/accounts.routes';
import categoriesRoutes from './routes/categories.routes';
import transactionsRoutes from './routes/transactions.routes';
import budgetsRoutes from './routes/budgets.routes';
import recurringRoutes from './routes/recurring.routes';
import reportsRoutes from './routes/reports.routes';
import importRoutes from './routes/import.routes';
import notificationsRoutes from './routes/notifications.routes';
import currenciesRoutes from './routes/currencies.routes';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigin.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  if (env.nodeEnv !== 'test') {
    app.use(morgan('dev'));
  }

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'smart-expense-tracker-api', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/accounts', accountsRoutes);
  app.use('/api/categories', categoriesRoutes);
  app.use('/api/transactions', transactionsRoutes);
  app.use('/api/budgets', budgetsRoutes);
  app.use('/api/recurring', recurringRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/import', importRoutes);
  app.use('/api/notifications', notificationsRoutes);
  app.use('/api/currencies', currenciesRoutes);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Endpoint not found' },
    });
  });

  app.use(errorHandler);

  return app;
}
