import { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { api } from '../services/api';
import { SUPPORTED_CURRENCIES } from '../utils/currency';
import { useAuth } from '../context/AuthContext';

export default function TransactionModal({ isOpen, onClose, onSaved, initialData = null }) {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [suggestedName, setSuggestedName] = useState('');

  const [form, setForm] = useState({
    type: 'EXPENSE',
    amount: '',
    currency: user?.defaultCurrency || 'INR',
    description: '',
    merchant: '',
    accountId: '',
    categoryId: '',
    date: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  useEffect(() => {
    if (!isOpen) return;
    Promise.all([api.get('/accounts'), api.get('/categories')])
      .then(([accRes, catRes]) => {
        const accs = accRes.data.data || [];
        const cats = catRes.data.data || [];
        setAccounts(accs);
        setCategories(cats);

        if (initialData) {
          setForm({
            type: initialData.type,
            amount: String(initialData.amount),
            currency: initialData.currency,
            description: initialData.description,
            merchant: initialData.merchant || '',
            accountId: initialData.accountId,
            categoryId: initialData.categoryId || '',
            date: new Date(initialData.date).toISOString().slice(0, 10),
            notes: initialData.notes || '',
          });
        } else {
          const defaultAcc = accs.find((a) => a.isDefault) || accs[0];
          setForm({
            type: 'EXPENSE',
            amount: '',
            currency: user?.defaultCurrency || 'INR',
            description: '',
            merchant: '',
            accountId: defaultAcc?.id || '',
            categoryId: '',
            date: new Date().toISOString().slice(0, 10),
            notes: '',
          });
        }
        setSuggestedName('');
        setError('');
      })
      .catch(() => setError('Failed to load accounts and categories'));
  }, [isOpen, initialData, user?.defaultCurrency]);

  // Auto-categorization suggestion when typing description
  useEffect(() => {
    if (!isOpen || initialData || !form.description.trim() || form.description.trim().length < 3) {
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await api.post('/categories/suggest', {
          description: form.description,
          merchant: form.merchant || undefined,
          type: form.type,
        });
        const suggested = res.data.data?.suggestedCategory;
        if (suggested) {
          setSuggestedName(suggested.name);
          if (!form.categoryId) {
            setForm((prev) => ({ ...prev, categoryId: suggested.id }));
          }
        } else {
          setSuggestedName('');
        }
      } catch {
        // ignore suggestion errors
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [form.description, form.merchant, form.type, isOpen, initialData]);

  if (!isOpen) return null;

  const filteredCategories = categories.filter((c) => c.type === form.type);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const numAmount = Number(form.amount);
    if (!numAmount || numAmount <= 0) {
      setError('Amount must be a positive number.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        amount: numAmount,
        categoryId: form.categoryId || null,
        merchant: form.merchant || null,
        notes: form.notes || null,
      };
      if (initialData?.id) {
        await api.put(`/transactions/${initialData.id}`, payload);
      } else {
        await api.post('/transactions', payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to save transaction');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">
            {initialData ? 'Edit Transaction' : 'Add Transaction'}
          </h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-950 p-1">
            {['EXPENSE', 'INCOME'].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setForm((f) => ({ ...f, type: t, categoryId: '' }))}
                className={`rounded-lg py-2 text-sm font-medium transition ${
                  form.type === t
                    ? t === 'EXPENSE'
                      ? 'bg-rose-500 text-white'
                      : 'bg-emerald-500 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {t === 'EXPENSE' ? 'Expense' : 'Income'}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-400">Amount</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="0.00"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">Currency</label>
              <select
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400">Description</label>
            <input
              type="text"
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="e.g., Swiggy lunch, Uber ride, Salary..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
            />
            {suggestedName && (
              <p className="mt-1 flex items-center gap-1 text-xs text-emerald-400">
                <Sparkles className="h-3.5 w-3.5" /> Auto-categorized as {suggestedName}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">Category</label>
              <select
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                <option value="">Uncategorized</option>
                {filteredCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">Account</label>
              <select
                required
                value={form.accountId}
                onChange={(e) => setForm({ ...form, accountId: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">Date</label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">Merchant (optional)</label>
              <input
                type="text"
                value={form.merchant}
                onChange={(e) => setForm({ ...form, merchant: e.target.value })}
                placeholder="e.g., Amazon"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-emerald-500 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-400 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : initialData ? 'Update' : 'Save Transaction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
