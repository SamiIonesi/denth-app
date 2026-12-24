import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/useAuth';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { api } from '@/lib/api';
import { useApiMutation, useApiQuery, type Paged } from '@/lib/queries';
import { useDebounced } from '@/lib/useDebounced';
import { useClinicServices } from '@/lib/useClinicServices';
import type { Doctor, Patient } from '@/types/domain';
import { SlotPicker } from './SlotPicker';

type Props = { open: boolean; onClose: () => void; fixedPatient?: Patient };

/** Staff books on behalf of a patient (phone or walk-in). The same rules as online booking apply. */
export function BookingModal({ open, onClose, fixedPatient }: Props) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [patientId, setPatientId] = useState(fixedPatient?.id ?? 0);
  const [doctorId, setDoctorId] = useState(user?.doctor?.id ?? 0);
  const [serviceId, setServiceId] = useState(0);
  const [start, setStart] = useState<string | null>(null);

  const query = useDebounced(search);
  const patients = useApiQuery<Paged<Patient>>('/patients', { search: query, limit: 8 }, open && !fixedPatient);
  const doctors = useApiQuery<Doctor[]>('/doctors', undefined, open);
  const doctor = doctors.data?.find((d) => d.id === doctorId);
  const { services: usable } = useClinicServices(doctor?.clinicId, doctor?.specialization.id);

  const mutation = useApiMutation({
    request: () =>
      api('/appointments', { method: 'POST', body: { patientId, doctorId, clinicMedicalServiceId: serviceId, dateTime: start } }),
    invalidate: ['/appointments', `/doctors/${doctorId}/slots`],
    successKey: 'appointments.booked',
    errorMap: { 409: t('appointments.slotTaken') },
    onSuccess: onClose,
  });

  // Doctors book for themselves, assistants for their clinic, admins for anyone.
  const staffDoctors = doctors.data?.filter((d) =>
    user?.role === 'DOCTOR' ? d.id === user.doctor?.id : user?.role === 'ASSISTANT' ? d.clinicId === user.assistant?.clinicId : true,
  );
  const canSubmit = patientId && doctorId && serviceId && start;

  return (
    <Modal open={open} onClose={onClose} title={t('appointments.newTitle')}>
      <div className="space-y-4">
        {fixedPatient ? (
          <p className="font-medium">
            {fixedPatient.firstName} {fixedPatient.lastName}
          </p>
        ) : (
          <>
            <Field label={t('appointments.searchPatient')}>
              {(id) => <Input id={id} value={search} onChange={(e) => setSearch(e.target.value)} />}
            </Field>
            <Field label={t('appointments.patient')}>
              {(id) => (
                <Select id={id} value={patientId} onChange={(e) => setPatientId(Number(e.target.value))}>
                  <option value={0}>{t('common.choose')}</option>
                  {patients.data?.data.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.firstName} {p.lastName} ({p.phoneNo})
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </>
        )}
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
              {staffDoctors?.map((d) => (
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
              {usable?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.medicalService.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <SlotPicker doctorId={doctorId || undefined} serviceId={serviceId || undefined} value={start} onChange={setStart} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            {t('common.back')}
          </Button>
          <Button disabled={!canSubmit} loading={mutation.isPending} onClick={() => mutation.mutate()}>
            {t('appointments.book')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
