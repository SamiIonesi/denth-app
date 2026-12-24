import { useTranslation } from 'react-i18next';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import type { Role } from '@/auth/types';
import { useAuth } from '@/auth/useAuth';
import { safeRedirect } from '@/lib/safeRedirect';
import { FullPageSpinner } from './ui/spinner';

/** Pages that need a signed-in user. Anonymous visitors are sent to the login page. */
export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();
  const { t } = useTranslation();

  if (status === 'loading') return <FullPageSpinner label={t('common.loading')} />;
  if (status === 'anonymous')
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}

/** Login/register pages: a signed-in user has no reason to see them. */
export function GuestOnly() {
  const { status } = useAuth();
  const location = useLocation();
  const { t } = useTranslation();

  if (status === 'loading') return <FullPageSpinner label={t('common.loading')} />;
  if (status === 'authenticated') {
    return <Navigate to={safeRedirect((location.state as { from?: string } | null)?.from)} replace />;
  }
  return <Outlet />;
}

/** Pages for some roles only (the API enforces it too; this keeps people out of screens that would just fail). */
export function RequireRole({ roles }: { roles: Role[] }) {
  const { user } = useAuth();
  return user && roles.includes(user.role) ? <Outlet /> : <Navigate to="/" replace />;
}
