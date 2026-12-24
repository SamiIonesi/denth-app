import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { LanguageSwitcher } from './LanguageSwitcher';
import { SlotStrip } from './SlotStrip';

export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative overflow-hidden bg-spruce px-6 py-6 text-enamel lg:px-12 lg:py-12">
        <div className="relative z-10 flex items-center justify-between lg:block">
          <Link to="/" className="font-display text-3xl font-semibold tracking-tight lg:text-5xl">
            DenTh
          </Link>
          <LanguageSwitcher tone="dark" className="lg:hidden" />
        </div>
        <p className="relative z-10 mt-6 hidden max-w-sm text-lg leading-snug text-enamel/85 lg:block">
          {t('brand.tagline')}
        </p>
        <SlotStrip className="absolute -bottom-10 left-12 right-[-3rem] hidden opacity-90 lg:block" />
        <p className="absolute bottom-6 left-12 z-10 hidden max-w-xs rounded-md bg-spruce-deep/80 px-3 py-2 text-sm text-enamel/90 lg:block">
          {t('brand.slotsCaption')}
        </p>
      </aside>

      <main className="flex flex-col px-5 py-8 sm:px-10 lg:px-16">
        <div className="hidden justify-end lg:flex">
          <LanguageSwitcher />
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-6">
          <h1 className="text-3xl font-semibold">{title}</h1>
          {subtitle && <p className="mt-2 text-ink-soft">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}
