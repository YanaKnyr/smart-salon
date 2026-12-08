import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { SessionStatus, useAuth } from './AuthProvider.jsx';
import { accountPath } from './roleRoutes.js';

export function RequireAuth({ role, allowPasswordChange = false }) {
  const { status, user } = useAuth();
  const location = useLocation();
  const returnTo = location.state?.returnTo ?? location.pathname + location.search;
  if (status === 'checking' || status === 'unavailable') return <SessionStatus />;
  if (status === 'guest') return <Navigate to="/login" state={{ returnTo }} replace />;
  if (user.mustChangePassword && !allowPasswordChange)
    return <Navigate to="/change-password" state={{ returnTo }} replace />;
  if (role && role !== user.role) return <Navigate to="/forbidden" replace />;
  return <Outlet />;
}

export function GuestOnly() {
  const { status, user } = useAuth();
  const { state } = useLocation();
  if (status === 'checking' || status === 'unavailable') return <SessionStatus />;
  return user ? (
    <Navigate to={accountPath(user, state?.returnTo)} state={state} replace />
  ) : (
    <Outlet />
  );
}
