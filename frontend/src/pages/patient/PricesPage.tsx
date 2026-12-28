import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Field, Select } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { QueryState } from '@/components/ui/query-state';
import { formatMoney } from '@/lib/format';
import { useApiQuery } from '@/lib/queries';
import type { Clinic, ClinicService } from '@/types/domain';

/** The price list of one clinic, as the patient sees it when booking. */
export default function PricesPage() {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState(0);
  const clinics = useApiQuery<Clinic[]>('/clinics');
  const clinicId = chosen || clinics.data?.[0]?.id || 0;
  const prices = useApiQuery<ClinicService[]>(`/clinics/${clinicId}/services`, undefined, clinicId > 0);

  const columns: Column<ClinicService>[] = [
    { key: 'name', header: t('appointments.service'), cell: (s) => <span className="font-medium">{s.medicalService.name}</span> },
    { key: 'spec', header: t('prices.specialization'), cell: (s) => s.medicalService.specialization?.name ?? t('prices.general') },
    { key: 'duration', header: t('prices.duration'), cell: (s) => t('prices.minutes', { count: s.medicalService.estimatedDurationMin }) },
    { key: 'price', header: t('prices.price'), align: 'right', cell: (s) => <span className="font-medium">{formatMoney(s.price)}</span> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={t('prices.title')} />
      <div className="max-w-sm">
        <Field label={t('book.clinic')}>
          {(id) => (
            <Select id={id} value={clinicId} onChange={(e) => setChosen(Number(e.target.value))}>
              {clinics.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          )}
        </Field>
      </div>
      {clinicId > 0 && (
        <QueryState query={prices}>
          {(rows) => <DataTable columns={columns} rows={rows} rowKey={(s) => s.id} />}
        </QueryState>
      )}
    </div>
  );
}
