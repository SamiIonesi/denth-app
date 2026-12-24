import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { BookingForm } from '@/components/appointments/BookingForm';
import { Alert } from '@/components/ui/alert';
import { Field, Select } from '@/components/ui/field';
import { PageHeader, Panel } from '@/components/ui/page-header';
import { QueryState } from '@/components/ui/query-state';
import { useApiQuery } from '@/lib/queries';
import type { Clinic, Doctor } from '@/types/domain';

export default function BookAppointmentPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [clinicId, setClinicId] = useState(0);
  const clinics = useApiQuery<Clinic[]>('/clinics');
  const doctors = useApiQuery<Doctor[]>('/doctors');
  const inClinic = doctors.data?.filter((d) => d.clinicId === clinicId);

  return (
    <div className="space-y-6">
      <PageHeader title={t('book.title')} />
      <p className="max-w-prose text-ink-soft">{t('book.intro')}</p>
      <Panel>
        <div className="space-y-4">
          <QueryState query={clinics}>
            {(list) => (
              <Field label={t('book.clinic')}>
                {(id) => (
                  <Select id={id} value={clinicId} onChange={(e) => setClinicId(Number(e.target.value))}>
                    <option value={0}>{t('common.choose')}</option>
                    {list.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
          </QueryState>
          {clinicId !== 0 && inClinic?.length === 0 && <Alert tone="info">{t('book.noDoctors')}</Alert>}
          {clinicId !== 0 && (
            // Changing the clinic remounts the form, so a doctor from another clinic is never kept.
            <BookingForm key={clinicId} doctors={inClinic} onDone={() => navigate('/my/appointments')} />
          )}
        </div>
      </Panel>
    </div>
  );
}
