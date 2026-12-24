import { useTranslation } from 'react-i18next';
import { displayName } from '@/auth/types';
import { useAuth } from '@/auth/useAuth';

export default function HomePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  if (!user) return null;

  const rows: [string, string | undefined][] = [
    [t('common.email'), user.email],
    [t('home.role'), t(`roles.${user.role}`)],
    [t('home.specialization'), user.doctor?.specialization?.name],
    [t('home.status'), user.emailVerified ? t('home.verified') : t('home.notVerified')],
  ];

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-semibold">{t('home.greeting', { name: displayName(user) })}</h1>

      <section
        aria-labelledby="account-heading"
        className="rounded-panel border border-line bg-paper p-5 sm:p-6"
      >
        <h2 id="account-heading" className="text-lg font-semibold">
          {t('home.account')}
        </h2>
        <dl className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {rows
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-ink-soft">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
        </dl>
      </section>

      <p className="max-w-prose text-ink-soft">
        {user.role === 'PATIENT' ? t('home.soonPatient') : t('home.soonStaff')}
      </p>
    </div>
  );
}
