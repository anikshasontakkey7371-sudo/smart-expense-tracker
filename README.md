# Smart Expense Tracker

A full-stack personal finance management platform built with React, Vite, Tailwind CSS, Node.js, Express, TypeScript, Prisma, and PostgreSQL.

## Features

- **Income & Expense Tracking**: Positive amount storage with `INCOME` / `EXPENSE` type separation and net cashflow calculation (`income - expenses`).
- **Multi-Currency Support**: Default `INR (₹)` with historical exchange rate snapshots (`baseAmount`, `exchangeRate`, `baseCurrency`) so past transactions never change value when rates update.
- **Automatic Categorization**: Rule-based categorization for common merchants and descriptions (Uber/Ola -> Transport, Swiggy/Zomato -> Food, Amazon/Flipkart -> Shopping, Rent -> Housing, Netflix/Spotify -> Entertainment, Electricity/Water -> Utilities, Salary -> Salary).
- **Budgets & Alerts**: Weekly and monthly budgets (category-specific or overall) with automatic threshold notifications.
- **Recurring Transactions**: Automated `node-cron` worker for recurring income and expenses.
- **CSV & Receipt OCR Import**: Upload bank CSV statements with preview & auto-categorization, or extract details from receipt text.
- **Interactive Reports & Insights**: Recharts cashflow trends, category breakdowns, budget utilization, and month-over-month spending insights.
- **PWA Ready**: Installable Progressive Web App with `manifest.webmanifest` and service worker.

## Quick Start (Docker Compose)

```bash
cp .env.example .env
docker compose up --build
```

- Web App: `http://localhost:8080`
- API Server: `http://localhost:4000/health`

## Local Development

1. Copy `.env.example` to `.env` and configure `DATABASE_URL` (PostgreSQL).
2. Install dependencies & push schema:
   ```bash
   cd apps/api
   npm install
   npx prisma generate
   npx prisma db push
   npx tsx prisma/seed.ts
   npm run dev
   ```
3. Start the frontend:
   ```bash
   cd apps/web
   npm install
   npm run dev
   ```
   Demo login (after seeding): `demo@smartexpense.in` / `Demo@1234`

## Testing

```bash
cd apps/api && npm test
cd apps/web && npm run build
```
