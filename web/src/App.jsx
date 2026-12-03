import { lazy } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import Layout from './components/Layout';
import { PageLoader } from './components/ui';
import { useAuth } from './context/AuthContext';
import Login from './pages/Login';

// Pages load on demand, so the camera scanner and chart library are only downloaded when needed.
const Alerts = lazy(() => import('./pages/Alerts'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Inventory = lazy(() => import('./pages/Inventory'));
const Labels = lazy(() => import('./pages/Labels'));
const NotFound = lazy(() => import('./pages/NotFound'));
const Pos = lazy(() => import('./pages/Pos'));
const ProductDetail = lazy(() => import('./pages/ProductDetail'));
const Reports = lazy(() => import('./pages/Reports'));
const Sales = lazy(() => import('./pages/Sales'));
const Scan = lazy(() => import('./pages/Scan'));
const UsersPage = lazy(() => import('./pages/Users'));

function RequireAuth({ children, admin = false }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <PageLoader label="Starting StockWise…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (admin && user.role !== 'admin') return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="products/:id" element={<ProductDetail />} />
        <Route path="labels" element={<Labels />} />
        <Route path="scan" element={<Scan />} />
        <Route path="pos" element={<Pos />} />
        <Route path="sales" element={<Sales />} />
        <Route path="reports" element={<Reports />} />
        <Route path="alerts" element={<Alerts />} />
        <Route
          path="users"
          element={
            <RequireAuth admin>
              <UsersPage />
            </RequireAuth>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
