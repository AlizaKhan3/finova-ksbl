import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Apply from './pages/Apply';
import Applications from './pages/Applications';
import ApplicationDetail from './pages/ApplicationDetail';
import Loans from './pages/Loans';
import LoanDetail from './pages/LoanDetail';
import Portfolio from './pages/Portfolio';
import AuditPage from './pages/Audit';
import Landing from './pages/Landing';
import WhatIf from './pages/WhatIf';
import Fairness from './pages/Fairness';
import PublicVerify from './pages/PublicVerify';
import Approvals from './pages/Approvals';
import ApprovalDetail from './pages/ApprovalDetail';
import DocumentReview from './pages/DocumentReview';
import Security from './pages/Security';

function RequireAuth({ children }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <FullScreen label="Opening your desk…" />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  return children;
}

function RequireRole({ roles, children }) {
  const { user } = useAuth();
  if (!roles.includes(user?.role)) {
    return (
      <div className="card p-6">
        <h1 className="font-display text-2xl">This desk is for another role</h1>
        <p className="mt-2 text-sm text-stone-600">Sign in with a loan officer or admin account to open it.</p>
      </div>
    );
  }
  return children;
}

function FullScreen({ label }) {
  return <div className="grid min-h-screen place-items-center text-sm text-stone-500">{label}</div>;
}

function Shell() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/verify" element={<PublicVerify />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route element={<RequireAuth><Layout /></RequireAuth>}>
        <Route path="/desk" element={<Dashboard />} />
        <Route path="/what-if" element={<WhatIf />} />
        <Route path="/apply" element={<RequireRole roles={['borrower']}><Apply /></RequireRole>} />
        <Route path="/applications" element={<Applications />} />
        <Route path="/applications/:id" element={<ApplicationDetail />} />
        <Route path="/loans" element={<Loans />} />
        <Route path="/loans/:id" element={<LoanDetail />} />
        <Route path="/portfolio" element={<RequireRole roles={['loan_officer', 'manager', 'admin']}><Portfolio /></RequireRole>} />
        <Route path="/approvals" element={<RequireRole roles={['loan_officer', 'manager', 'admin']}><Approvals /></RequireRole>} />
        <Route path="/approvals/:id" element={<RequireRole roles={['loan_officer', 'manager', 'admin']}><ApprovalDetail /></RequireRole>} />
        <Route path="/documents/:id" element={<RequireRole roles={['loan_officer', 'manager', 'admin']}><DocumentReview /></RequireRole>} />
        <Route path="/admin/security" element={<RequireRole roles={['admin']}><Security /></RequireRole>} />
        <Route path="/fairness" element={<RequireRole roles={['admin']}><Fairness /></RequireRole>} />
        <Route path="/audit" element={<RequireRole roles={['loan_officer', 'manager', 'admin']}><AuditPage /></RequireRole>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}
