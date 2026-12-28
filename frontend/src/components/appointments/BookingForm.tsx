import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Field, Select } from '@/components/ui/field';
import { api } from '@/lib/api';
import { useApiMutation } from '@/lib/queries';
import { useClinicServices } from '@/lib/useClinicServices';
import type { Doctor } from '@/types/domain';
import { SlotPicker } from './SlotPicker';

type Props = {
  /** Set when staff book for a patient; patients book for themselves and leave it out. */
  patientId?: number;
  /** Staff must pick the patient first, so they hold the button back until then. */
  blocked?: boolean;
  doctors: Doctor[] | undefined;
  initialDoctorId?: number;
  onDone: () => void;
  onCancel?: () => void;
};

/** Doctor, service and a free slot: the one booking form, used by patients and by staff. */
export function BookingForm({ patientId, blocked, doctors, initialDoctorId, onDone, onCancel }: Props) {
  const { t } = useTranslation();
  const [doctorId, setDoctorId] = useState(initialDoctorId ?? 0);
  const [serviceId, setServiceId] = useState(0);
  const [start, setStart] = useState<string | null>(null);

  const doctor = doctors?.find((d) => d.id === doctorId);
  const { services } = useClinicServices(doctor?.clinicId, doctor?.specialization.id);

  const book = useApiMutation({
    request: () =>
      api('/appointments', {
        method: 'POST',
        body: { ...(patientId ? { patientId } : {}), doctorId, clinicMedicalServiceId: serviceId, dateTime: start },
      }),
    invalidate: ['/appointments', `/doctors/${doctorId}/slots`],
    successKey: 'appointments.booked',
    errorMap: { 409: t('appointments.slotTaken') },
    onSuccess: onDone,
  });

  return (
    <div className="space-y-4">
      <Field label={t('appointments.doctor')}>
        {(id) => (
          <Select
            id={id}
            value={doctorId}
            onChange={(e) => {
              setDoctorId(Number(e.target.value));
              setServiceId(0);
              setStart(null);
            }}
          >
            <option value={0}>{t('common.choose')}</option>
            {doctors?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.firstName} {d.lastName} - {d.specialization.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={t('appointments.service')}>
        {(id) => (
          <Select
            id={id}
            value={serviceId}
            disabled={!doctor}
            onChange={(e) => {
              setServiceId(Number(e.target.value));
              setStart(null);
            }}
          >
            <option value={0}>{t('common.choose')}</option>
            {services?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.medicalService.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <SlotPicker
        doctorId={doctorId || undefined}
        serviceId={serviceId || undefined}
        value={start}
        onChange={setStart}
        allowWaiting={!patientId}
      />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            {t('common.back')}
          </Button>
        )}
        <Button disabled={blocked || !doctorId || !serviceId || !start} loading={book.isPending} onClick={() => book.mutate()}>
          {t('appointments.book')}
        </Button>
      </div>
    </div>
  );
}
