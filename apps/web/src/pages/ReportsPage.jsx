import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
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
import { formatCurrency } from '../utils/currency';
import { useAuth } from '../context/AuthContext';

export default function ReportsPage() {
  const { user } = useAuth();
  const [cashflow, setCashflow] = useState([]);
  const [categories, setCategories] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const currency = user?.defaultCurrency || 'INR';

  useEffect(() => {
    Promise.all([
      api.get('/reports/cashflow?months=6'),
      api.get('/reports/categories'),
      api.get('/reports/budgets'),
    ])
      .then(([cfRes, catRes, budRes]) => {
        setCashflow(cfRes.data.data || []);
        setCategories(catRes.data.data?.breakdown || []);
        setBudgets(budRes.data.data || []);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Financial Reports</h1>
        <p className="text-sm text-slate-400">Interactive cashflow, category distribution, and budget variance</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="mb-4 text-sm font-semibold text-white">Income vs Expenses (6 Months)</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cashflow}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="period" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  formatter={(v) => formatCurrency(v, currency)}
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px' }}
                />
                <Bar dataKey="income" fill="#10b981" radius={[6, 6, 0, 0]} name="Income" />
                <Bar dataKey="expense" fill="#f43f5e" radius={[6, 6, 0, 0]} name="Expense" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="mb-4 text-sm font-semibold text-white">Category Breakdown</h2>
          {categories.length === 0 ? (
            <div className="flex h-72 items-center justify-center text-sm text-slate-500">
              No category spending data available.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={categories} dataKey="amount" nameKey="name" innerRadius={45} outerRadius={80}>
                      {categories.map((c, idx) => (
                        <Cell key={idx} fill={c.color || '#6366f1'} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(v) => formatCurrency(v, currency)}
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2 text-xs">
                {categories.map((c, idx) => (
                  <div key={idx} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-300">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                      {c.name}
                    </span>
                    <span className="font-medium text-white">
                      {formatCurrency(c.amount, currency)} ({c.percentage}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <h2 className="mb-4 text-sm font-semibold text-white">Budget Utilization</h2>
        {budgets.length === 0 ? (
          <p className="text-sm text-slate-500">No active budgets.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
                <tr>
                  <th className="py-2">Budget</th>
                  <th className="py-2">Period</th>
                  <th className="py-2 text-right">Spent</th>
                  <th className="py-2 text-right">Limit</th>
                  <th className="py-2 text-right">Usage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {budgets.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3 font-medium text-white">{b.name}</td>
                    <td className="py-3 text-slate-400">{b.period}</td>
                    <td className="py-3 text-right text-slate-200">{formatCurrency(b.spent, b.currency)}</td>
                    <td className="py-3 text-right text-slate-400">{formatCurrency(b.amount, b.currency)}</td>
                    <td className="py-3 text-right font-semibold text-emerald-400">{b.percentage}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
