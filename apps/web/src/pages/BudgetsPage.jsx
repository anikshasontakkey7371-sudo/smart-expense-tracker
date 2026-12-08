import { useEffect, useState } from 'react';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { formatCurrency } from '../utils/currency';
import { useAuth } from '../context/AuthContext';

export default function BudgetsPage() {
  const { user } = useAuth();
  const [budgets, setBudgets] = useState([]);
  const [categories, setCategories] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    name: '',
    categoryId: '',
    amount: '',
    period: 'MONTHLY',
    alertThreshold: '80',
  });

  const loadData = () => {
    Promise.all([api.get('/budgets'), api.get('/categories?type=EXPENSE')])
      .then(([bRes, cRes]) => {
        setBudgets(bRes.data.data || []);
        setCategories(cRes.data.data || []);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    await api.post('/budgets', {
      name: form.name,
      categoryId: form.categoryId || null,
      amount: Number(form.amount),
      currency: user?.defaultCurrency || 'INR',
      period: form.period,
      alertThreshold: Number(form.alertThreshold),
    });
    setForm({ name: '', categoryId: '', amount: '', period: 'MONTHLY', alertThreshold: '80' });
    setShowForm(false);
    loadData();
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this budget?')) return;
    await api.delete(`/budgets/${id}`);
    loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Budgets</h1>
          <p className="text-sm text-slate-400">Set monthly and weekly limits with automatic alerts</p>
        </div>
        <button
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-400"
        >
          <Plus className="h-4 w-4" /> New Budget
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="grid gap-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:grid-cols-2 lg:grid-cols-5"
        >
          <input
            type="text"
            required
            placeholder="Budget name (e.g., Food)"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <select
            value={form.categoryId}
            onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            <option value="">Overall (All Categories)</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            required
            min="1"
            placeholder="Limit Amount"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <select
            value={form.period}
            onChange={(e) => setForm({ ...form, period: e.target.value })}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            <option value="MONTHLY">Monthly</option>
            <option value="WEEKLY">Weekly</option>
          </select>
          <button
            type="submit"
            className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-400"
          >
            Create Budget
          </button>
        </form>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {budgets.map((b) => (
          <div key={b.id} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-white">{b.name}</h3>
                  <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                    {b.period}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  {b.category ? b.category.name : 'All Expense Categories'}
                </p>
              </div>
              <button
                onClick={() => handleDelete(b.id)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 flex justify-between text-xs">
                <span className="text-slate-300">
                  Spent: <strong className="text-white">{formatCurrency(b.spent, b.currency)}</strong>
                </span>
                <span className="text-slate-400">
                  Limit: {formatCurrency(b.amount, b.currency)} ({b.percentage}%)
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full ${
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

            {b.status !== 'ON_TRACK' && (
              <p
                className={`mt-3 flex items-center gap-1.5 text-xs ${
                  b.status === 'EXCEEDED' ? 'text-rose-400' : 'text-amber-400'
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {b.status === 'EXCEEDED'
                  ? 'Budget limit exceeded!'
                  : `Approaching limit (${b.alertThreshold}% threshold reached)`}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
