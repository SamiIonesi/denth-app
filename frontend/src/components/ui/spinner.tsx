import { Loader2 } from 'lucide-react';

export function FullPageSpinner({ label }: { label: string }) {
  return (
    <div className="flex min-h-dvh items-center justify-center text-ink-soft" role="status">
      <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden />
      <span className="text-sm">{label}</span>
    </div>
  );
}

/** Inline loading state for a block of a page. */
export function Spinner({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center py-10 text-ink-soft" role="status">
      <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden />
      <span className="text-sm">{label}</span>
    </div>
  );
}
