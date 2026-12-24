import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/useAuth';
import { Field, Input, Select } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { useApiQuery, type Paged } from '@/lib/queries';
import { useDebounced } from '@/lib/useDebounced';
import type { Doctor, Patient } from '@/types/domain';
import { BookingForm } from './BookingForm';

type Props = { open: boolean; onClose: () => void; fixedPatient?: Patient };

/** Staff books on behalf of a patient (phone or walk-in). The same rules as online booking apply. */
export function BookingModal({ open, onClose, fixedPatient }: Props) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [patientId, setPatientId] = useState(fixedPatient?.id ?? 0);

  const query = useDebounced(search);
  const patients = useApiQuery<Paged<Patient>>('/patients', { search: query, limit: 8 }, open && !fixedPatient);
  const allDoctors = useApiQuery<Doctor[]>('/doctors', undefined, open);

  // Doctors book for themselves, assistants for their clinic, admins for anyone.
  const doctors = allDoctors.data?.filter((d) =>
    user?.role === 'DOCTOR' ? d.id === user.doctor?.id : user?.role === 'ASSISTANT' ? d.clinicId === user.assistant?.clinicId : true,
  );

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
        <BookingForm
          patientId={patientId || undefined}
          blocked={!patientId}
          doctors={doctors}
          initialDoctorId={user?.role === 'DOCTOR' ? user.doctor?.id : undefined}
          onDone={onClose}
          onCancel={onClose}
        />
      </div>
    </Modal>
  );
}
