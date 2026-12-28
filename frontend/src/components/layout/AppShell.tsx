import { LogOut, Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet } from 'react-router-dom';
import { toast } from 'sonner';
import { displayName, type CurrentUser } from '@/auth/types';
import { useAuth } from '@/auth/useAuth';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { apiErrorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { NotificationBell } from '@/components/realtime/NotificationBell';
import { RealtimeProvider } from '@/components/realtime/RealtimeProvider';
import { LanguageSwitcher } from './LanguageSwitcher';
import { navFor } from './navigation';

function Sidebar({ user, onNavigate }: { user: CurrentUser; onNavigate?: () => void }) {
  const { t } = useTranslation();
  const { logout } = useAuth();

  return (
    <div className="flex h-full flex-col bg-spruce text-enamel">
      <div className="flex items-center justify-between px-6 py-6">
        <span className="font-display text-3xl font-semibold tracking-tight">DenTh</span>
        <span className="hidden lg:block">
          <NotificationBell />
        </span>
      </div>
      <nav className="flex-1 space-y-1 px-3" aria-label="Principal">
        {navFor(user.role).map(({ to, labelKey, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex h-11 items-center gap-3 rounded-control px-3 text-sm font-medium transition-colors',
                isActive ? 'bg-enamel text-spruce' : 'text-enamel/80 hover:bg-enamel/10',
              )
            }
          >
            <Icon className="h-4 w-4" aria-hidden />
            {t(labelKey)}
          </NavLink>
        ))}
      </nav>
      <div className="space-y-3 border-t border-enamel/15 p-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{displayName(user)}</p>
          <p className="text-sm text-enamel/70">{t(`roles.${user.role}`)}</p>
        </div>
        <div className="flex items-center justify-between">
          <LanguageSwitcher tone="dark" />
          <button
            type="button"
            onClick={logout}
            className="flex h-9 items-center gap-2 rounded-md px-2 text-sm text-enamel/80 hover:bg-enamel/10"
          >
            <LogOut className="h-4 w-4" aria-hidden />
            {t('common.logout')}
          </button>
        </div>
      </div>
    </div>
  );
}

function UnverifiedBanner({ email }: { email: string }) {
  const { t } = useTranslation();
  const [sending, setSending] = useState(false);

  const resend = async () => {
    setSending(true);
    try {
      await api('/auth/resend-verification', { method: 'POST', body: { email } });
      toast.success(t('shell.resent'));
    } catch (error) {
      toast.error(apiErrorMessage(error, t));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-brass/25 px-4 py-2 text-sm">
      <span>{t('shell.unverifiedBanner')}</span>
      <Button variant="ghost" size="sm" onClick={() => void resend()} loading={sending}>
        {t('shell.resend')}
      </Button>
    </div>
  );
}

export function AppShell() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!user) return null;

  return (
    <RealtimeProvider>
      <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="hidden lg:sticky lg:top-0 lg:block lg:h-dvh">
          <Sidebar user={user} />
        </aside>

        <header className="flex h-14 items-center justify-between bg-spruce px-4 text-enamel lg:hidden">
          <span className="font-display text-2xl font-semibold tracking-tight">DenTh</span>
          <div className="flex items-center gap-1">
            <NotificationBell />
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label={t('common.openMenu')}
              aria-expanded={open}
              className="flex h-10 w-10 items-center justify-center rounded-md hover:bg-enamel/10"
            >
              <Menu className="h-5 w-5" aria-hidden />
            </button>
          </div>
        </header>

        {open && (
          <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
            <button
              type="button"
              aria-label={t('common.closeMenu')}
              className="absolute inset-0 bg-ink/50"
              onClick={() => setOpen(false)}
            />
            <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-xl">
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t('common.closeMenu')}
                className="absolute right-3 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-md text-enamel hover:bg-enamel/10"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
              <Sidebar user={user} onNavigate={() => setOpen(false)} />
            </div>
          </div>
        )}

        <div className="min-w-0">
          {!user.emailVerified && <UnverifiedBanner email={user.email} />}
          <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-8">
            <Outlet />
          </main>
        </div>
      </div>
    </RealtimeProvider>
  );
}
