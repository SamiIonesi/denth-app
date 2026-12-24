import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Props = { tone?: 'error' | 'success' | 'info'; children: ReactNode; className?: string };

const tones = {
  error: { box: 'bg-signal-soft text-signal border-signal/30', Icon: AlertCircle },
  success: { box: 'bg-spruce-soft text-spruce border-spruce/20', Icon: CheckCircle2 },
  info: { box: 'bg-mist/60 text-ink border-line', Icon: Info },
};

export function Alert({ tone = 'info', children, className }: Props) {
  const { box, Icon } = tones[tone];
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 rounded-control border px-3.5 py-3 text-sm', box, className)}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
}
