import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDate, formatMoney } from '@/lib/format';
import type { Treatment } from '@/types/domain';

type Props = { treatment: Treatment; actions?: ReactNode; children?: ReactNode };

/** One treatment as a card: what was done, what it costs, what is paid. Shared by doctor and patient views. */
export function TreatmentSummary({ treatment: tr, actions, children }: Props) {
  const { t } = useTranslation();
  const totals: [string, string][] = [
    [t('treatments.total'), tr.totals.total],
    [t('treatments.paid'), tr.totals.paid],
    [t('treatments.balance'), tr.totals.balance],
  ];
  return (
    <li className="rounded-control border border-line p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-medium">{formatDate(tr.date)}</div>
          <p className="mt-1 whitespace-pre-line text-sm">{tr.description}</p>
        </div>
        {actions && <div className="flex shrink-0 gap-1">{actions}</div>}
      </div>
      {tr.items.length > 0 && (
        <ul className="mt-3 text-sm text-ink-soft">
          {tr.items.map((i) => (
            <li key={i.clinicMedicalServiceId}>
              {i.quantity} x {i.clinicMedicalService.medicalService.name} ({formatMoney(i.unitPrice)})
            </li>
          ))}
        </ul>
      )}
      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {totals.map(([label, value]) => (
          <div key={label}>
            <dt className="inline text-ink-soft">{label}: </dt>
            <dd className="inline font-medium">{formatMoney(value)}</dd>
          </div>
        ))}
      </dl>
      {children}
    </li>
  );
}
