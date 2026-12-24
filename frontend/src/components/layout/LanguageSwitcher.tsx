import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/useAuth';
import type { Lang } from '@/auth/types';
import { cn } from '@/lib/utils';

const LANGS: Lang[] = ['ro', 'en'];

export function LanguageSwitcher({
  className,
  tone = 'light',
}: {
  className?: string;
  tone?: 'light' | 'dark';
}) {
  const { i18n, t } = useTranslation();
  const { setLanguage } = useAuth();
  const current = i18n.language.slice(0, 2);

  return (
    <div role="group" aria-label={t('common.language')} className={cn('inline-flex gap-1', className)}>
      {LANGS.map((lng) => {
        const active = current === lng;
        return (
          <button
            key={lng}
            type="button"
            onClick={() => void setLanguage(lng)}
            aria-pressed={active}
            className={cn(
              'h-8 min-w-9 rounded-md px-2 text-sm font-medium uppercase transition-colors',
              tone === 'dark'
                ? active
                  ? 'bg-enamel text-spruce'
                  : 'text-enamel/70 hover:bg-enamel/10'
                : active
                  ? 'bg-spruce text-enamel'
                  : 'text-ink-soft hover:bg-spruce-soft',
            )}
          >
            {lng}
          </button>
        );
      })}
    </div>
  );
}
