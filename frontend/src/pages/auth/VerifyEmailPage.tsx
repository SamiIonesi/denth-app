import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { StatusMessage } from '@/components/layout/StatusMessage';
import { api } from '@/lib/api';

export default function VerifyEmailPage() {
  const { t } = useTranslation();
  const token = useSearchParams()[0].get('token') ?? '';

  // The token works once. useQuery de-duplicates the request, so React StrictMode
  // (which mounts components twice in development) cannot spend the token before the real call.
  const verification = useQuery({
    queryKey: ['verify-email', token],
    queryFn: () => api(`/auth/verify-email?token=${encodeURIComponent(token)}`, { auth: false }),
    enabled: !!token,
    retry: false,
    staleTime: Infinity,
  });

  const failed = !token || verification.isError;
  const title =
    verification.isPending && token
      ? t('verify.working')
      : failed
        ? t('verify.failTitle')
        : t('verify.okTitle');

  return (
    <AuthLayout title={title}>
      {verification.isPending && token ? (
        <p className="text-ink-soft">{t('common.loading')}</p>
      ) : (
        <StatusMessage
          tone={failed ? 'error' : 'success'}
          title={title}
          text={failed ? t('verify.failText') : t('verify.okText')}
        >
          <Link to="/login" className="inline-block font-medium text-spruce underline underline-offset-4">
            {t('common.backToLogin')}
          </Link>
        </StatusMessage>
      )}
    </AuthLayout>
  );
}
