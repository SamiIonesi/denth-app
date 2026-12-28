import { useQuery } from '@tanstack/react-query';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { PageHeader, Panel } from '@/components/ui/page-header';
import { Spinner } from '@/components/ui/spinner';
import { api } from '@/lib/api';
import type { Payment } from '@/types/domain';

const POLL_MS = 2000;
const MAX_POLLS = 15;

/**
 * Where the card provider sends the patient back to. The payment is confirmed by the provider's
 * webhook, which can arrive a moment after the redirect, so the page asks again for a few seconds.
 */
export default function PaymentResultPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const paymentId = Number(params.get('paymentId'));
  const cancelled = params.get('status') === 'cancelled';
  const valid = Number.isInteger(paymentId) && paymentId > 0;

  const polls = useRef(0);
  const payment = useQuery({
    queryKey: [`/payments/${paymentId}`, { result: true }],
    queryFn: async () => ({ payment: await api<Payment>(`/payments/${paymentId}`), polls: ++polls.current }),
    enabled: valid && !cancelled,
    refetchInterval: (q) =>
      q.state.data?.payment.status === 'PENDING' && q.state.data.polls < MAX_POLLS ? POLL_MS : false,
  });

  if (!valid) return <Alert tone="error">{t('checkout.invalid')}</Alert>;

  const status = payment.data?.payment.status;
  const waiting = !cancelled && (payment.isPending || (status === 'PENDING' && payment.data!.polls < MAX_POLLS));

  return (
    <div className="mx-auto max-w-md space-y-6">
      <PageHeader title={t('paymentResult.title')} />
      <Panel>
        {cancelled || status === 'FAILED' ? (
          <Alert tone="error">{t(cancelled ? 'paymentResult.cancelled' : 'paymentResult.failed')}</Alert>
        ) : waiting ? (
          <Spinner label={t('paymentResult.waiting')} />
        ) : status === 'COMPLETED' ? (
          <Alert tone="success">{t('paymentResult.success')}</Alert>
        ) : (
          <Alert tone="info">{t('paymentResult.stillPending')}</Alert>
        )}
        <Link to="/payments" className="mt-4 inline-block text-sm font-medium text-spruce underline">
          {t('paymentResult.toPayments')}
        </Link>
      </Panel>
    </div>
  );
}
