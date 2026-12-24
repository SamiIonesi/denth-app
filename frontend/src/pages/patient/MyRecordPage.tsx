import { CreditCard, Download } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TreatmentSummary } from '@/components/patient/TreatmentSummary';
import { Button } from '@/components/ui/button';
import { PageHeader, Panel } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { QueryState } from '@/components/ui/query-state';
import { api } from '@/lib/api';
import { goToCheckout } from '@/lib/checkout';
import { useDocumentDownload } from '@/lib/documents';
import { formatDate, formatDateTime } from '@/lib/format';
import { useApiMutation, useApiQuery, usePaged } from '@/lib/queries';
import type { MedicalRecord, Treatment } from '@/types/domain';

const PAGE_SIZE = 10;

function RecordPanel() {
  const { t } = useTranslation();
  const query = useApiQuery<MedicalRecord>('/medical-records/me');
  return (
    <Panel title={t('record.title')}>
      <QueryState query={query}>
        {({ record }) => (
          <dl className="space-y-4">
            <div>
              <dt className="text-sm text-ink-soft">{t('record.history')}</dt>
              <dd className="whitespace-pre-line">{record.medicalHistory || t('myRecord.empty')}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-soft">{t('record.allergies')}</dt>
              <dd className="whitespace-pre-line">{record.allergies || t('myRecord.empty')}</dd>
            </div>
            <p className="text-sm text-ink-soft">{t('record.updated', { date: formatDateTime(record.updatedAt) })}</p>
          </dl>
        )}
      </QueryState>
    </Panel>
  );
}

function TreatmentsList() {
  const { t } = useTranslation();
  const download = useDocumentDownload();
  const [page, setPage] = useState(1);
  const list = usePaged<Treatment>('/treatments', { page, limit: PAGE_SIZE });

  const pay = useApiMutation({
    request: (treatment: Treatment) =>
      api<{ checkoutUrl: string }>('/payments/online', { method: 'POST', body: { treatmentId: treatment.id } }),
    errorMap: { 400: t('myRecord.cannotPay'), 409: t('myRecord.pendingPayment') },
    onSuccess: (result) => goToCheckout(result.checkoutUrl),
  });

  return (
    <Panel title={t('treatments.title')}>
      <QueryState query={list}>
        {(result) =>
          result.data.length === 0 ? (
            <p className="text-ink-soft">{t('treatments.none')}</p>
          ) : (
            <>
              <ul className="space-y-4">
                {result.data.map((tr) => (
                  <TreatmentSummary
                    key={tr.id}
                    treatment={tr}
                    actions={
                      Number(tr.totals.balance) > 0 && (
                        <Button size="sm" loading={pay.isPending} onClick={() => pay.mutate(tr)}>
                          <CreditCard className="h-4 w-4" aria-hidden />
                          {t('myRecord.payOnline')}
                        </Button>
                      )
                    }
                  >
                    {tr.medicalDocuments.length > 0 && (
                      <ul className="mt-4 space-y-1.5 border-t border-line pt-4">
                        {tr.medicalDocuments.map((doc) => (
                          <li key={doc.id} className="flex items-center justify-between gap-2 text-sm">
                            <span>
                              {t(`documentType.${doc.type}`)} <span className="text-ink-soft">({formatDate(doc.uploadedAt)})</span>
                            </span>
                            <Button size="sm" variant="ghost" aria-label={t('documents.download')} onClick={() => void download(doc)}>
                              <Download className="h-4 w-4" aria-hidden />
                            </Button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </TreatmentSummary>
                ))}
              </ul>
              <Pagination page={page} total={result.total} limit={PAGE_SIZE} onPage={setPage} />
            </>
          )
        }
      </QueryState>
    </Panel>
  );
}

export default function MyRecordPage() {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <PageHeader title={t('myRecord.title')} />
      <p className="max-w-prose text-ink-soft">{t('myRecord.intro')}</p>
      <RecordPanel />
      <TreatmentsList />
    </div>
  );
}
