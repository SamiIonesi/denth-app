import { CheckCircle2, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';

type Props = { tone: 'success' | 'error'; title: string; text?: string; children?: ReactNode };

/** Result screens (account created, link expired...) that end an auth flow. */
export function StatusMessage({ tone, title, text, children }: Props) {
  const Icon = tone === 'success' ? CheckCircle2 : XCircle;
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <Icon
          className={`mt-1 h-6 w-6 shrink-0 ${tone === 'success' ? 'text-ok' : 'text-signal'}`}
          aria-hidden
        />
        <div>
          <p className="font-display text-xl font-semibold">{title}</p>
          {text && <p className="mt-1 text-ink-soft">{text}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}
