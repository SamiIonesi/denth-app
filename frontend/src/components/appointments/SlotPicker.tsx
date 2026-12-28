import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Field, Input } from '@/components/ui/field';
import { QueryState } from '@/components/ui/query-state';
import { JoinWaitingListButton } from './JoinWaitingListButton';
import { today } from '@/lib/format';
import { useApiQuery } from '@/lib/queries';
import { cn } from '@/lib/utils';
import type { Slots } from '@/types/domain';

type Props = {
  doctorId?: number;
  serviceId?: number;
  value: string | null;
  onChange: (start: string) => void;
  /** Patients only: offer the waiting list when the chosen day has no free slot. */
  allowWaiting?: boolean;
};

/** Pick a day, then one of the doctor's free 30-minute slots (the same grid the patient sees). */
export function SlotPicker({ doctorId, serviceId, value, onChange, allowWaiting }: Props) {
  const { t } = useTranslation();
  const [date, setDate] = useState(today());
  const ready = Boolean(doctorId && serviceId && date);
  const slots = useApiQuery<Slots>(
    `/doctors/${doctorId}/slots`,
    { date, clinicMedicalServiceId: serviceId },
    ready,
  );

  return (
    <div className="space-y-3">
      <Field label={t('appointments.day')}>
        {(id) => <Input id={id} type="date" min={today()} value={date} onChange={(e) => setDate(e.target.value)} />}
      </Field>
      {!ready ? (
        <p className="text-sm text-ink-soft">{t('appointments.pickDoctorService')}</p>
      ) : (
        <QueryState query={slots}>
          {(data) =>
            data.slots.length === 0 ? (
              <div className="space-y-3">
                <p className="text-sm text-ink-soft">{t('appointments.noSlots')}</p>
                {allowWaiting && doctorId && serviceId && (
                  <JoinWaitingListButton doctorId={doctorId} serviceId={serviceId} date={date} />
                )}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="radiogroup" aria-label={t('appointments.slots')}>
                {data.slots.map((slot) => (
                  <button
                    key={slot.start}
                    type="button"
                    role="radio"
                    aria-checked={value === slot.start}
                    onClick={() => onChange(slot.start)}
                    className={cn(
                      'h-10 rounded-control border text-sm font-medium transition-colors',
                      value === slot.start
                        ? 'border-spruce bg-spruce text-enamel'
                        : 'border-brass bg-paper hover:bg-brass/20',
                    )}
                  >
                    {slot.time}
                  </button>
                ))}
              </div>
            )
          }
        </QueryState>
      )}
    </div>
  );
}
