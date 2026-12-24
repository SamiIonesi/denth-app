import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

type Tone = 'neutral' | 'info' | 'ok' | 'warn' | 'danger';

const toneClass: Record<Tone, string> = {
  neutral: 'bg-mist text-ink-soft',
  info: 'bg-spruce-soft text-spruce',
  ok: 'bg-ok/15 text-ok',
  warn: 'bg-brass/25 text-ink',
  danger: 'bg-signal-soft text-signal',
};

/** Every status the backend can return, mapped once to a colour. Labels live under `status.*`. */
const statusTone: Record<string, Tone> = {
  REQUESTED: 'warn',
  CONFIRMED: 'info',
  CANCELLED: 'neutral',
  COMPLETED: 'ok',
  PENDING: 'warn',
  FAILED: 'danger',
  REFUNDED: 'neutral',
  SENT: 'warn',
  DELIVERED: 'ok',
};

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium', toneClass[tone])}>
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  return <Badge tone={statusTone[status] ?? 'neutral'}>{t(`status.${status}`)}</Badge>;
}
