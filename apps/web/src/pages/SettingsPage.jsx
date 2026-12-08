import { useEffect, useState } from 'react';
import { Bell, Check, Plus, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { SUPPORTED_CURRENCIES, formatDate } from '../utils/currency';

export default function SettingsPage() {
  const { user, updateProfile } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [defaultCurrency, setDefaultCurrency] = useState(user?.defaultCurrency || 'INR');
  const [savedMsg, setSavedMsg] = useState('');

  const [accounts, setAccounts] = useState([]);
  const [newAcc, setNewAcc] = useState({ name: '', type: 'BANK', currency: 'INR' });
  const [notifications, setNotifications] = useState([]);

  const loadSettingsData = () => {
    Promise.all([api.get('/accounts'), api.get('/notifications')])
      .then(([aRes, nRes]) => {
        setAccounts(aRes.data.data || []);
        setNotifications(nRes.data.data?.items || []);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadSettingsData();
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    await updateProfile({ name, defaultCurrency });
    setSavedMsg('Profile preferences updated.');
    setTimeout(() => setSavedMsg(''), 3000);
  };

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    if (!newAcc.name.trim()) return;
    await api.post('/accounts', newAcc);
    setNewAcc({ name: '', type: 'BANK', currency: defaultCurrency });
    loadSettingsData();
  };

  const handleDeleteAccount = async (id) => {
    if (!confirm('Delete this account?')) return;
    await api.delete(`/accounts/${id}`);
    loadSettingsData();
  };

  const handleMarkRead = async (id) => {
    await api.patch(`/notifications/${id}/read`);
    loadSettingsData();
  };

  const handleMarkAllRead = async () => {
    await api.patch('/notifications/read-all');
    loadSettingsData();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Settings & Notifications</h1>
        <p className="text-sm text-slate-400">Manage profile preferences, payment accounts, and alerts</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Profile Settings */}
        <form onSubmit={handleSaveProfile} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">Profile & Currency</h2>
          {savedMsg && <p className="text-xs text-emerald-400">{savedMsg}</p>}
          <div>
            <label className="mb-1 block text-xs text-slate-400">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Default Base Currency</label>
            <select
              value={defaultCurrency}
              onChange={(e) => setDefaultCurrency(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol}) - {c.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-400"
          >
            Save Preferences
          </button>
        </form>

        {/* Payment Accounts */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">Payment Accounts</h2>
          <form onSubmit={handleCreateAccount} className="flex flex-wrap gap-2">
            <input
              type="text"
              required
              placeholder="Account name"
              value={newAcc.name}
              onChange={(e) => setNewAcc({ ...newAcc, name: e.target.value })}
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
            <select
              value={newAcc.type}
              onChange={(e) => setNewAcc({ ...newAcc, type: e.target.value })}
              className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
            >
              <option value="BANK">Bank</option>
              <option value="UPI">UPI</option>
              <option value="CREDIT_CARD">Card</option>
              <option value="CASH">Cash</option>
              <option value="WALLET">Wallet</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>

          <div className="divide-y divide-slate-800">
            {accounts.map((acc) => (
              <div key={acc.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <span className="font-medium text-white">{acc.name}</span>
                  <span className="ml-2 text-xs text-slate-400">
                    {acc.type} • {acc.currency}
                  </span>
                </div>
                <button
                  onClick={() => handleDeleteAccount(acc.id)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Notifications */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold text-white">
            <Bell className="h-4 w-4 text-emerald-400" /> Notifications
          </h2>
          <button onClick={handleMarkAllRead} className="text-xs text-emerald-400 hover:underline">
            Mark all as read
          </button>
        </div>
        {notifications.length === 0 ? (
          <p className="text-sm text-slate-500">No notifications yet.</p>
        ) : (
          <div className="space-y-2.5">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`flex items-start justify-between rounded-xl border p-3.5 text-xs ${
                  n.isRead
                    ? 'border-slate-800 bg-slate-950/40 text-slate-400'
                    : 'border-emerald-500/30 bg-emerald-500/5 text-slate-200'
                }`}
              >
                <div>
                  <p className="font-semibold text-white">{n.title}</p>
                  <p className="mt-0.5">{n.message}</p>
                  <p className="mt-1 text-[10px] text-slate-500">{formatDate(n.createdAt)}</p>
                </div>
                {!n.isRead && (
                  <button
                    onClick={() => handleMarkRead(n.id)}
                    className="rounded-lg border border-slate-700 p-1.5 text-emerald-400 hover:bg-slate-800"
                    title="Mark as read"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
