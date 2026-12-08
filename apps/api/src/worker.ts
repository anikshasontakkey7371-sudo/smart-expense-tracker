import cron from 'node-cron';
import { processDueRecurringRules } from './services/recurring.service';

export function startRecurringWorker() {
  // Run every hour at minute 0
  const task = cron.schedule('0 * * * *', async () => {
    try {
      const count = await processDueRecurringRules(new Date());
      if (count > 0) {
        console.log(`[RecurringWorker] Processed ${count} due recurring rule(s).`);
      }
    } catch (err) {
      console.error('[RecurringWorker] Error processing recurring rules:', err);
    }
  });

  console.log('[RecurringWorker] Scheduled hourly recurring transaction check.');
  return task;
}

if (require.main === module) {
  startRecurringWorker();
}
