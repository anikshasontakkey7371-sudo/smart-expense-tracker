import { useEffect, useState } from 'react';
import { Play, Plus, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { formatCurrency, formatDate } from '../utils/currency';
import { useAuth } from '../context/AuthContext';

export default function RecurringPage() {
  const { user } = useAuth();
  const [rules, setRules] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    description: '',
    type: 'EXPENSE',
    amount: '',
    frequency: 'MONTHLY',
    accountId: '',
    categoryId: '',
    nextRunAt: new Date().toISOString().slice(0, 10),
  });

  const loadAll = () => {
    Promise.all([api.get('/recurring'), api.get('/accounts'), api.get('/categories')])
      .then(([rRes, aRes, cRes]) => {
        setRules(rRes.data.data || []);
        const accs = aRes.data.data || [];
        setAccounts(accs);
        setCategories(cRes.data.data || []);
        if (accs.length > 0 && !form.accountId) {
          setForm((f) => ({ ...f, accountId: accs[0].id }));
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    await api.post('/recurring', {
      ...form,
      amount: Number(form.amount),
      currency: user?.defaultCurrency || 'INR',
      categoryId: form.categoryId || null,
    });
    setShowForm(false);
    setForm((f) => ({ ...f, description: '', amount: '' }));
    loadAll();
  };

  const handleRunNow = async (id) => {
    await api.post(`/recurring/${id}/run`);
    loadAll();
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this recurring rule?')) return;
    await api.delete(`/recurring/${id}`);
    loadAll();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Recurring Transactions</h1>
          <p className="text-sm text-slate-400">Automate rent, subscriptions, and salary credits</p>
        </div>
        <button
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-400"
        >
          <Plus className="h-4 w-4" /> Add Rule
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="grid gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:grid-cols-2 lg:grid-cols-4"
        >
          <input
            type="text"
            required
            placeholder="Description (e.g., Netflix)"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <select
            value={form.type}
            onChange={(e) => setForm({ ...form, type: e.target.value, categoryId: '' })}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            <option value="EXPENSE">Expense</option>
            <option value="INCOME">Income</option>
          </select>
          <input
            type="number"
            required
            min="1"
            placeholder="Amount"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <select
            value={form.frequency}
            onChange={(e) => setForm({ ...form, frequency: e.target.value })}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            <option value="DAILY">Daily</option>
            <option value="WEEKLY">Weekly</option>
            <option value="MONTHLY">Monthly</option>
            <option value="YEARLY">Yearly</option>
          </select>
          <select
            required
            value={form.accountId}
            onChange={(e) => setForm({ ...form, accountId: e.target.value })}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <select
            value={form.categoryId}
            onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            <option value="">Uncategorized</option>
            {categories
              .filter((c) => c.type === form.type)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
          <input
            type="date"
            required
            value={form.nextRunAt}
            onChange={(e) => setForm({ ...form, nextRunAt: e.target.value })}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <button
            type="submit"
            className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-400"
          >
            Save Rule
          </button>
        </form>
      )}

      <div className="space-y-3">
        {rules.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-500">
            No recurring rules yet.
          </div>
        ) : (
          rules.map((r) => (
            <div
              key={r.id}
              className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-white">{r.description}</span>
                  <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                    {r.frequency}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Next run: {formatDate(r.nextRunAt)} • {r.account?.name} •{' '}
                  {r.category?.name || 'Uncategorized'}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <span
                  className={`text-sm font-bold ${
                    r.type === 'INCOME' ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {r.type === 'INCOME' ? '+' : '-'}
                  {formatCurrency(r.amount, r.currency)}
                </span>
                <button
                  onClick={() => handleRunNow(r.id)}
                  title="Run now"
                  className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800 hover:text-emerald-400"
                >
                  <Play className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => handleDelete(r.id)}
                  className="rounded-lg border border-slate-700 p-2 text-slate-400 hover:bg-rose-500/20 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
