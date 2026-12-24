import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { api } from '@/lib/api';
import { useApiMutation } from '@/lib/queries';
import type { Appointment } from '@/types/domain';
import { SlotPicker } from './SlotPicker';

type Props = { appointment: Appointment | null; onClose: () => void };

export function RescheduleModal({ appointment, onClose }: Props) {
  const { t } = useTranslation();
  const [start, setStart] = useState<string | null>(null);
  const mutation = useApiMutation({
    request: (dateTime: string) =>
      api(`/appointments/${appointment?.id}/reschedule`, { method: 'PATCH', body: { dateTime } }),
    invalidate: ['/appointments'],
    successKey: 'appointments.rescheduled',
    errorMap: { 409: t('appointments.slotTaken'), 400: t('appointments.tooLate') },
    onSuccess: onClose,
  });

  return (
    <Modal open={appointment !== null} onClose={onClose} title={t('appointments.reschedule')}>
      {appointment && (
        <div className="space-y-5">
          <p className="text-sm text-ink-soft">
            {appointment.patient.firstName} {appointment.patient.lastName} -{' '}
            {appointment.clinicMedicalService.medicalService.name}
          </p>
          <SlotPicker
            doctorId={appointment.doctorId}
            serviceId={appointment.clinicMedicalService.id}
            value={start}
            onChange={setStart}
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={onClose}>
              {t('common.back')}
            </Button>
            <Button disabled={!start} loading={mutation.isPending} onClick={() => start && mutation.mutate(start)}>
              {t('appointments.moveHere')}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
