import { Bell } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useApiMutation, useApiQuery } from '@/lib/queries';
import { cn } from '@/lib/utils';
import type { NotificationItem } from '@/types/domain';

/** The bell with the unread count and a panel listing the latest notifications. */
export function NotificationBell({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const count = useApiQuery<{ count: number }>('/notifications/unread-count');
  const list = useApiQuery<NotificationItem[]>('/notifications', undefined, open);
  const unread = count.data?.count ?? 0;

  const readOne = useApiMutation<number>({
    request: (id) => api(`/notifications/${id}/read`, { method: 'PATCH' }),
    invalidate: ['/notifications'],
  });
  const readAll = useApiMutation({
    request: () => api('/notifications/read-all', { method: 'PATCH' }),
    invalidate: ['/notifications'],
  });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onClick = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={t('notifications.title')}
        aria-expanded={open}
        className={cn(
          'relative flex h-10 w-10 items-center justify-center rounded-md',
          tone === 'dark' ? 'text-enamel hover:bg-enamel/10' : 'text-ink hover:bg-spruce-soft',
        )}
      >
        <Bell className="h-5 w-5" aria-hidden />
        {unread > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-signal px-1 text-[10px] font-semibold text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('notifications.title')}
          className="fixed inset-x-3 top-16 z-50 max-h-[70dvh] overflow-y-auto rounded-panel border border-line bg-paper p-3 text-ink shadow-xl sm:absolute sm:inset-x-auto sm:left-0 sm:top-12 sm:w-80"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">{t('notifications.title')}</h2>
            {unread > 0 && (
              <Button variant="ghost" size="sm" onClick={() => readAll.mutate()} loading={readAll.isPending}>
                {t('notifications.readAll')}
              </Button>
            )}
          </div>
          {list.isPending ? (
            <p className="p-3 text-sm text-ink-soft">{t('common.loading')}</p>
          ) : !list.data?.length ? (
            <p className="p-3 text-sm text-ink-soft">{t('notifications.empty')}</p>
          ) : (
            <ul className="space-y-1">
              {list.data.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => !n.read && readOne.mutate(n.id)}
                    className={cn(
                      'w-full rounded-control p-3 text-left text-sm hover:bg-spruce-soft',
                      !n.read && 'bg-spruce-soft/60 font-medium',
                    )}
                  >
                    <span className="block">{n.message}</span>
                    <span className="mt-1 block text-xs font-normal text-ink-soft">
                      {formatDateTime(n.createdAt)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
