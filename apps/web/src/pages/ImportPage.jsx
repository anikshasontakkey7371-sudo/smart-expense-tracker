import { useEffect, useState } from 'react';
import { CheckCircle2, FileSpreadsheet, Receipt } from 'lucide-react';
import { api } from '../services/api';
import { formatCurrency, formatDate } from '../utils/currency';

export default function ImportPage() {
  const [accounts, setAccounts] = useState([]);
  const [accountId, setAccountId] = useState('');
  const [file, setFile] = useState(null);
  const [previewRows, setPreviewRows] = useState([]);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [ocrText, setOcrText] = useState('');
  const [ocrResult, setOcrResult] = useState(null);

  useEffect(() => {
    api
      .get('/accounts')
      .then((res) => {
        const accs = res.data.data || [];
        setAccounts(accs);
        if (accs.length > 0) setAccountId(accs[0].id);
      })
      .catch(() => {});
  }, []);

  const handlePreviewCsv = async () => {
    if (!file) return;
    setError('');
    setStatusMsg('');
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await api.post('/import/csv?preview=true', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setPreviewRows(res.data.data?.rows || []);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to parse CSV');
    } finally {
      setLoading(false);
    }
  };

  const handleImportCsv = async () => {
    if (!file) return;
    setError('');
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('accountId', accountId);
      const res = await api.post('/import/csv', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setStatusMsg(`Successfully imported ${res.data.data?.importedCount || 0} transactions!`);
      setPreviewRows([]);
      setFile(null);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to import CSV');
    } finally {
      setLoading(false);
    }
  };

  const handleParseOcr = async (e) => {
    e.preventDefault();
    if (!ocrText.trim()) return;
    setError('');
    const res = await api.post('/import/ocr', { text: ocrText });
    setOcrResult(res.data.data);
  };

  const handleSaveOcr = async () => {
    if (!ocrResult || !accountId) return;
    await api.post('/transactions', {
      accountId,
      categoryId: ocrResult.suggestedCategoryId,
      type: ocrResult.type,
      amount: ocrResult.amount || 1,
      currency: ocrResult.currency,
      description: ocrResult.description,
      merchant: ocrResult.merchant,
      date: ocrResult.date,
      source: 'OCR',
    });
    setStatusMsg('Receipt transaction saved!');
    setOcrResult(null);
    setOcrText('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Import Statements & Receipts</h1>
        <p className="text-sm text-slate-400">
          Upload bank CSV statements with automatic categorization or parse receipt text
        </p>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          <CheckCircle2 className="h-4 w-4" /> {statusMsg}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* CSV Import */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
          <div className="flex items-center gap-2 text-white font-semibold">
            <FileSpreadsheet className="h-5 w-5 text-emerald-400" />
            <h2>CSV Bank Statement Import</h2>
          </div>
          <p className="text-xs text-slate-400">
            Supports columns: <code>date, description, amount, type</code> or <code>date, narration, debit, credit</code>.
          </p>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Target Account</label>
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.currency})
                </option>
              ))}
            </select>
          </div>

          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="block w-full text-sm text-slate-300 file:mr-4 file:rounded-xl file:border-0 file:bg-slate-800 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-slate-700"
          />

          <div className="flex gap-3">
            <button
              type="button"
              disabled={!file || loading}
              onClick={handlePreviewCsv}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
            >
              Preview Rows
            </button>
            <button
              type="button"
              disabled={!file || loading}
              onClick={handleImportCsv}
              className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-400 disabled:opacity-40"
            >
              {loading ? 'Processing...' : 'Import All'}
            </button>
          </div>
        </div>

        {/* OCR Receipt Parser */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
          <div className="flex items-center gap-2 text-white font-semibold">
            <Receipt className="h-5 w-5 text-sky-400" />
            <h2>Receipt OCR Extractor</h2>
          </div>
          <form onSubmit={handleParseOcr} className="space-y-3">
            <textarea
              rows={4}
              value={ocrText}
              onChange={(e) => setOcrText(e.target.value)}
              placeholder={"Paste receipt text, e.g.:\nSwiggy Instamart\nDate: 2026-12-08\nGrand Total: 645.50"}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-white focus:border-sky-500 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-400"
            >
              Extract Details
            </button>
          </form>

          {ocrResult && (
            <div className="rounded-xl border border-slate-700 bg-slate-950 p-4 text-xs space-y-1.5">
              <p className="text-slate-300">
                Merchant: <strong className="text-white">{ocrResult.merchant}</strong>
              </p>
              <p className="text-slate-300">
                Amount: <strong className="text-emerald-400">{formatCurrency(ocrResult.amount, ocrResult.currency)}</strong>
              </p>
              <p className="text-slate-300">
                Suggested Category:{' '}
                <strong className="text-white">{ocrResult.suggestedCategoryName || 'Uncategorized'}</strong>
              </p>
              <button
                onClick={handleSaveOcr}
                className="mt-2 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-400"
              >
                Save as Transaction
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Preview Table */}
      {previewRows.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60">
          <div className="border-b border-slate-800 px-4 py-3 text-sm font-semibold text-white">
            Preview ({previewRows.length} rows detected)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400">
                <tr>
                  <th className="px-4 py-2">Date</th>
                  <th className="px-4 py-2">Description</th>
                  <th className="px-4 py-2">Suggested Category</th>
                  <th className="px-4 py-2">Type</th>
                  <th className="px-4 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {previewRows.slice(0, 20).map((row, idx) => (
                  <tr key={idx}>
                    <td className="px-4 py-2 text-slate-300">{formatDate(row.date)}</td>
                    <td className="px-4 py-2 text-white">{row.description}</td>
                    <td className="px-4 py-2 text-emerald-400">{row.suggestedCategoryName || 'Uncategorized'}</td>
                    <td className="px-4 py-2 text-slate-300">{row.type}</td>
                    <td className="px-4 py-2 text-right font-medium text-white">
                      {formatCurrency(row.amount, row.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
