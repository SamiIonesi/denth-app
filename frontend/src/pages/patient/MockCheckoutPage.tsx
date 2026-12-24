import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PageHeader, Panel } from '@/components/ui/page-header';
import { QueryState } from '@/components/ui/query-state';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { useApiMutation, useApiQuery } from '@/lib/queries';
import type { Payment } from '@/types/domain';

/** Stand-in for the card form of a real provider. Used only while no Stripe key is configured. */
export default function MockCheckoutPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const paymentId = Number(useSearchParams()[0].get('paymentId'));
  const valid = Number.isInteger(paymentId) && paymentId > 0;
  const payment = useApiQuery<Payment>(`/payments/${paymentId}`, undefined, valid);

  const confirm = useApiMutation({
    request: () => api(`/payments/${paymentId}/mock-confirm`, { method: 'POST' }),
    invalidate: ['/payments', '/treatments'],
    successKey: 'checkout.paid',
    errorMap: { 409: t('checkout.notPending'), 403: t('checkout.notAvailable') },
    onSuccess: () => navigate('/payments', { replace: true }),
  });

  if (!valid) return <Alert tone="error">{t('checkout.invalid')}</Alert>;

  return (
    <div className="mx-auto max-w-md space-y-6">
      <PageHeader title={t('checkout.title')} />
      <Alert tone="info">{t('checkout.demo')}</Alert>
      <QueryState query={payment}>
        {(p) => (
          <Panel>
            <dl className="space-y-3">
              <div>
                <dt className="text-sm text-ink-soft">{t('payments.for')}</dt>
                <dd className="font-medium">{p.allocations.map((a) => a.treatment.description).join(', ')}</dd>
              </div>
              <div>
                <dt className="text-sm text-ink-soft">{t('payments.amount')}</dt>
                <dd className="font-display text-3xl font-semibold">{formatMoney(p.amount)}</dd>
              </div>
            </dl>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onClick={() => navigate('/my/record')}>
                {t('checkout.decline')}
              </Button>
              <Button loading={confirm.isPending} disabled={p.status !== 'PENDING'} onClick={() => confirm.mutate()}>
                {t('checkout.pay')}
              </Button>
            </div>
          </Panel>
        )}
      </QueryState>
    </div>
  );
}
