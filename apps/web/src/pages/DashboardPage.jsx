import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Lightbulb,
  PiggyBank,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import { formatCurrency, formatDate } from '../utils/currency';
import { useAuth } from '../context/AuthContext';

export default function DashboardPage({ refreshTrigger }) {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [cashflow, setCashflow] = useState([]);
  const [categories, setCategories] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [recentTx, setRecentTx] = useState([]);
  const [insights, setInsights] = useState([]);
  const [loading, setLoading] = useState(true);

  const currency = summary?.currency || user?.defaultCurrency || 'INR';

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get('/reports/summary'),
      api.get('/reports/cashflow?months=6'),
      api.get('/reports/categories'),
      api.get('/reports/budgets'),
      api.get('/transactions?limit=5'),
      api.get('/reports/insights'),
    ])
      .then(([sumRes, cfRes, catRes, budRes, txRes, insRes]) => {
        setSummary(sumRes.data.data);
        setCashflow(cfRes.data.data || []);
        setCategories(catRes.data.data?.breakdown || []);
        setBudgets(budRes.data.data || []);
        setRecentTx(txRes.data.data || []);
        setInsights(insRes.data.data || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [refreshTrigger]);

  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Financial Overview</h1>
        <p className="text-sm text-slate-400">Your current month cashflow, budgets, and spending insights</p>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Total Income</span>
            <span className="rounded-lg bg-emerald-500/15 p-2 text-emerald-400">
              <ArrowDownLeft className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-white">
            {formatCurrency(summary?.totalIncome || 0, currency)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Total Expenses</span>
            <span className="rounded-lg bg-rose-500/15 p-2 text-rose-400">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-white">
            {formatCurrency(summary?.totalExpenses || 0, currency)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Net Cashflow</span>
            <span className="rounded-lg bg-sky-500/15 p-2 text-sky-400">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p
            className={`mt-3 text-2xl font-bold ${
              (summary?.netCashflow || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatCurrency(summary?.netCashflow || 0, currency)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Savings Rate</span>
            <span className="rounded-lg bg-violet-500/15 p-2 text-violet-400">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-white">{summary?.savingsRate ?? 0}%</p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="mb-4 text-sm font-semibold text-white">Cashflow Trend (Last 6 Months)</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={cashflow}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="period" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px' }}
                />
                <Area type="monotone" dataKey="income" stroke="#10b981" fill="#10b981" fillOpacity={0.2} name="Income" />
                <Area type="monotone" dataKey="expense" stroke="#f43f5e" fill="#f43f5e" fillOpacity={0.2} name="Expense" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="mb-4 text-sm font-semibold text-white">Spending by Category</h2>
          {categories.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-500">
              No expense data this month
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center">
              <ResponsiveContainer width="100%" height="75%">
                <PieChart>
                  <Pie data={categories} dataKey="amount" nameKey="name" innerRadius={48} outerRadius={75} paddingAngle={3}>
                    {categories.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color || '#6366f1'} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value) => formatCurrency(value, currency)}
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-slate-300">
                {categories.slice(0, 4).map((c, idx) => (
                  <span key={idx} className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                    {c.name} ({c.percentage}%)
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Budgets & Insights */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <PiggyBank className="h-4 w-4 text-emerald-400" /> Active Budgets
            </h2>
            <Link to="/budgets" className="text-xs text-emerald-400 hover:underline">
              Manage
            </Link>
          </div>
          {budgets.length === 0 ? (
            <p className="text-sm text-slate-500">No budgets configured yet.</p>
          ) : (
            <div className="space-y-4">
              {budgets.slice(0, 4).map((b) => (
                <div key={b.id}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="font-medium text-slate-200">{b.name}</span>
                    <span className="text-slate-400">
                      {formatCurrency(b.spent, b.currency)} / {formatCurrency(b.amount, b.currency)} ({b.percentage}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        b.status === 'EXCEEDED'
                          ? 'bg-rose-500'
                          : b.status === 'WARNING'
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, b.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
            <Lightbulb className="h-4 w-4 text-amber-400" /> Spending Insights
          </h2>
          {insights.length === 0 ? (
            <p className="text-sm text-slate-500">Add more transactions to unlock personalized insights.</p>
          ) : (
            <div className="space-y-3">
              {insights.map((ins, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl border p-3 text-xs ${
                    ins.type === 'warning'
                      ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                      : ins.type === 'positive'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                      : 'border-sky-500/30 bg-sky-500/10 text-sky-200'
                  }`}
                >
                  <p className="font-semibold">{ins.title}</p>
                  <p className="mt-0.5 opacity-90">{ins.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Recent Transactions</h2>
          <Link to="/transactions" className="text-xs text-emerald-400 hover:underline">
            View all
          </Link>
        </div>
        {recentTx.length === 0 ? (
          <p className="text-sm text-slate-500">No transactions yet.</p>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {recentTx.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="text-sm font-medium text-white">{tx.description}</p>
                  <p className="text-xs text-slate-400">
                    {formatDate(tx.date)} • {tx.category?.name || 'Uncategorized'} • {tx.account?.name}
                  </p>
                </div>
                <div className="text-right">
                  <p
                    className={`text-sm font-semibold ${
                      tx.type === 'INCOME' ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {tx.type === 'INCOME' ? '+' : '-'}
                    {formatCurrency(tx.amount, tx.currency)}
                  </p>
                  {tx.currency !== tx.baseCurrency && (
                    <p className="text-[11px] text-slate-500">
                      ≈ {formatCurrency(tx.baseAmount, tx.baseCurrency)}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
