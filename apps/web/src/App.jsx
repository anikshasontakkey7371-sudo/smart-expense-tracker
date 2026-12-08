import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import AppLayout from './layouts/AppLayout';
import TransactionModal from './components/TransactionModal';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import TransactionsPage from './pages/TransactionsPage';
import BudgetsPage from './pages/BudgetsPage';
import RecurringPage from './pages/RecurringPage';
import ImportPage from './pages/ImportPage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';

function AppRoutes() {
  const [quickModalOpen, setQuickModalOpen] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const bumpRefresh = () => setRefreshTrigger((n) => n + 1);

  return (
    <>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <AppLayout onQuickAdd={() => setQuickModalOpen(true)} />
            </ProtectedRoute>
          }
        >
          <Route index element={<DashboardPage refreshTrigger={refreshTrigger} />} />
          <Route
            path="transactions"
            element={<TransactionsPage refreshTrigger={refreshTrigger} onMutate={bumpRefresh} />}
          />
          <Route path="budgets" element={<BudgetsPage />} />
          <Route path="recurring" element={<RecurringPage />} />
          <Route path="import" element={<ImportPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <TransactionModal
        isOpen={quickModalOpen}
        onClose={() => setQuickModalOpen(false)}
        onSaved={bumpRefresh}
      />
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}
