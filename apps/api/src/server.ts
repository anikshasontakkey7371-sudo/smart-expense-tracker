import { createApp } from './app';
import { env } from './utils/env';
import { prisma } from './utils/prisma';
import { startRecurringWorker } from './worker';

const app = createApp();

const server = app.listen(env.port, () => {
  console.log(`Smart Expense Tracker API listening on http://localhost:${env.port}`);
});

if (process.env.ENABLE_EMBEDDED_WORKER !== 'false') {
  startRecurringWorker();
}

async function shutdown() {
  console.log('Shutting down API server...');
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
