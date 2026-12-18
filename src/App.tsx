import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { WMSProvider, useWMS } from './context/WMSContext';
import { useTranslation } from './hooks/useTranslation';
import { UserRole } from './types';
import DashboardLayout from './layouts/DashboardLayout';
import PWAInstallPrompt from './components/PWAInstallPrompt';
import Login from './pages/Login';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import VerifyEmail from './pages/VerifyEmail';
import LandingPage from './pages/LandingPage';
import Dashboard from './pages/Dashboard';
import AdminManagement from './pages/AdminManagement';
import CapturerManagement from './pages/CapturerManagement';
import CapturerDashboard from './pages/CapturerDashboard';
import WorkerManagement from './pages/WorkerManagement';
import AttendanceManagement from './pages/AttendanceManagement';
import EarningsManagement from './pages/EarningsManagement';
import PaymentManagement from './pages/PaymentManagement';
import ReportManagement from './pages/ReportManagement';
import DocumentManagement from './pages/DocumentManagement';
import LocationManagement from './pages/LocationManagement';
import WorkerTypesManagement from './pages/WorkerTypesManagement';
import ActivityLogs from './pages/ActivityLogs';
import SecurityMonitoring from './pages/SecurityMonitoring';
import SyncStatus from './pages/SyncStatus';
import Profile from './pages/Profile';
import Settings from './pages/Settings';
import SystemReset from './pages/SystemReset';

// Shown until the stored session has been verified, so neither a dashboard nor
// the login form flashes while authentication status is still unknown.
function AuthLoadingScreen() {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center" role="status" aria-live="polite">
      <div className="flex flex-col items-center space-y-3 text-white">
        <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-semibold text-slate-300">{t.loading}</p>
      </div>
    </div>
  );
}

// Authenticated-only area. Unauthenticated visits (including direct URL entry)
// are sent to the Login page, remembering where the user wanted to go.
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { currentUser, authReady } = useAuth();
  const location = useLocation();
  if (!authReady) return <AuthLoadingScreen />;
  if (!currentUser) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

// Login/Landing are for anonymous users; a signed-in user is sent to their
// intended protected page (if any) or to their role's dashboard.
function PublicOnly({ children }: { children: React.ReactNode }) {
  const { currentUser, authReady } = useAuth();
  const location = useLocation();
  if (!authReady) return <AuthLoadingScreen />;
  if (currentUser) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from && from !== '/login' && from !== '/landing' && from !== '/' ? from : '/dashboard'} replace />;
  }
  return <>{children}</>;
}

// Pages restricted to specific roles; everyone else lands on their own dashboard.
function RoleRoute({ roles, children }: { roles: UserRole[]; children: React.ReactNode }) {
  const { currentUser } = useAuth();
  if (!currentUser) return <Navigate to="/login" replace />;
  if (!roles.includes(currentUser.role)) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

// Inner app content that can safely use context hooks (rendered inside providers)
function AppContent() {
  const { t } = useTranslation();
  const { settings } = useWMS();
  const appName = settings.appName || 'Workers Management System';

  React.useEffect(() => {
    document.title = appName;
  }, [appName]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
        <Route path="/forgot-password" element={<PublicOnly><ForgotPassword /></PublicOnly>} />
        <Route path="/reset-password" element={<PublicOnly><ResetPassword /></PublicOnly>} />
        <Route path="/verify-email" element={<PublicOnly><VerifyEmail /></PublicOnly>} />
        <Route path="/" element={<LandingPage />} />
        <Route path="/landing" element={<Navigate to="/" replace />} />
        <Route element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="admins" element={<RoleRoute roles={['SUPER_ADMIN']}><AdminManagement /></RoleRoute>} />
          <Route path="capturers" element={<RoleRoute roles={['SUPER_ADMIN', 'ADMIN']}><CapturerManagement /></RoleRoute>} />
          <Route path="capturers/:capturerId" element={<RoleRoute roles={['SUPER_ADMIN', 'ADMIN', 'CAPTURER']}><CapturerDashboard /></RoleRoute>} />
          <Route path="workers" element={<WorkerManagement />} />
          <Route path="attendance" element={<AttendanceManagement />} />
          <Route path="earnings" element={<EarningsManagement />} />
          <Route path="payments" element={<PaymentManagement />} />
          <Route path="reports" element={<ReportManagement />} />
          <Route path="documents" element={<RoleRoute roles={['SUPER_ADMIN', 'ADMIN']}><DocumentManagement /></RoleRoute>} />
          <Route path="locations" element={<RoleRoute roles={['SUPER_ADMIN', 'ADMIN']}><LocationManagement /></RoleRoute>} />
          <Route path="worker-types" element={<RoleRoute roles={['SUPER_ADMIN', 'ADMIN']}><WorkerTypesManagement /></RoleRoute>} />
          <Route path="activity-logs" element={<RoleRoute roles={['SUPER_ADMIN', 'ADMIN']}><ActivityLogs /></RoleRoute>} />
          <Route path="security" element={<RoleRoute roles={['SUPER_ADMIN', 'ADMIN']}><SecurityMonitoring /></RoleRoute>} />
          <Route path="sync-status" element={<SyncStatus />} />
          <Route path="profile" element={<Profile />} />
          <Route path="settings" element={<Settings />} />
          <Route path="system-reset" element={<RoleRoute roles={['SUPER_ADMIN']}><SystemReset /></RoleRoute>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <WMSProvider>
        <AppContent />
        <PWAInstallPrompt />
      </WMSProvider>
    </AuthProvider>
  );
}
