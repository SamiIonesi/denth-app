import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { ConfirmModal } from '@/components/ui/modal';
import { Panel } from '@/components/ui/page-header';
import { QueryState } from '@/components/ui/query-state';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useApiMutation, useApiQuery } from '@/lib/queries';
import type { WaitingEntry } from '@/types/domain';

/** The patient's own waiting-list entries, with the option to leave a list. */
export function WaitingListPanel() {
  const { t } = useTranslation();
  const [target, setTarget] = useState<WaitingEntry | null>(null);
  const list = useApiQuery<WaitingEntry[]>('/waiting-list');
  const leave = useApiMutation({
    request: (id: number) => api(`/waiting-list/${id}`, { method: 'DELETE' }),
    invalidate: ['/waiting-list'],
    successKey: 'waiting.left',
    onSuccess: () => setTarget(null),
  });

  const columns: Column<WaitingEntry>[] = [
    { key: 'date', header: t('appointments.day'), cell: (e) => <span className="font-medium">{formatDate(e.date)}</span> },
    { key: 'doctor', header: t('appointments.doctor'), cell: (e) => `${e.doctor.firstName} ${e.doctor.lastName} (${e.doctor.clinic.shortName})` },
    { key: 'service', header: t('appointments.service'), cell: (e) => e.clinicMedicalService.medicalService.name },
    {
      key: 'state',
      header: t('common.status'),
      cell: (e) => <Badge tone={e.notifiedAt ? 'ok' : 'warn'}>{t(e.notifiedAt ? 'waiting.opened' : 'waiting.waiting')}</Badge>,
    },
  ];

  return (
    <Panel title={t('waiting.title')}>
      <p className="mb-4 max-w-prose text-sm text-ink-soft">{t('waiting.explain')}</p>
      <QueryState query={list}>
        {(rows) => (
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(e) => e.id}
            actions={(e) => (
              <Button size="sm" variant="ghost" onClick={() => setTarget(e)}>
                {t('waiting.leave')}
              </Button>
            )}
          />
        )}
      </QueryState>
      <ConfirmModal
        open={target !== null}
        title={t('waiting.leaveTitle')}
        text={t('waiting.leaveText')}
        confirmLabel={t('waiting.leave')}
        loading={leave.isPending}
        onClose={() => setTarget(null)}
        onConfirm={() => target && leave.mutate(target.id)}
      />
    </Panel>
  );
}
