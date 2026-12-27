import { ArrowLeft, CalendarPlus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@/auth/useAuth';
import { BookingModal } from '@/components/appointments/BookingModal';
import { MedicalRecordPanel } from '@/components/patient/MedicalRecordPanel';
import { PaymentsPanel } from '@/components/patient/PaymentsPanel';
import { TreatmentsPanel } from '@/components/patient/TreatmentsPanel';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PageHeader, Panel } from '@/components/ui/page-header';
import { QueryState } from '@/components/ui/query-state';
import { Tabs } from '@/components/ui/tabs';
import { formatDate } from '@/lib/format';
import { useApiQuery } from '@/lib/queries';
import type { Patient } from '@/types/domain';

type Tab = 'record' | 'treatments' | 'payments';

export default function PatientDetailPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const patientId = Number(useParams().id);
  const [tab, setTab] = useState<Tab>('record');
  const [booking, setBooking] = useState(false);
  const patient = useApiQuery<Patient>(`/patients/${patientId}`, undefined, Number.isInteger(patientId));
  // Medical data is for the treating doctor only; assistants and admins see contact details.
  const isDoctor = user?.role === 'DOCTOR';

  return (
    <div className="space-y-6">
      <Link to="/patients" className="inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {t('patients.back')}
      </Link>
      <QueryState query={patient}>
        {(p) => (
          <>
            <PageHeader title={`${p.firstName} ${p.lastName}`}>
              {user?.role !== 'ADMIN' && (
                <Button variant="secondary" onClick={() => setBooking(true)}>
                  <CalendarPlus className="h-4 w-4" aria-hidden />
                  {t('appointments.new')}
                </Button>
              )}
            </PageHeader>
            <Panel title={t('patients.contact')}>
              <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
                {[
                  [t('common.phone'), p.phoneNo],
                  [t('common.email'), p.user.email],
                  [t('patients.birthDate'), p.birthDate ? formatDate(p.birthDate) : null],
                  [t('patients.city'), p.city?.name],
                ].map(([label, value]) =>
                  value ? (
                    <div key={label}>
                      <dt className="text-sm text-ink-soft">{label}</dt>
                      <dd className="font-medium">{value}</dd>
                    </div>
                  ) : null,
                )}
              </dl>
            </Panel>
            {isDoctor && !p.medicalAccess && <Alert tone="info">{t('patients.noMedicalAccess')}</Alert>}
            {isDoctor && p.medicalAccess && (
              <>
                <Tabs
                  value={tab}
                  onChange={setTab}
                  tabs={[
                    { id: 'record', label: t('record.title') },
                    { id: 'treatments', label: t('treatments.title') },
                    { id: 'payments', label: t('payments.title') },
                  ]}
                />
                {tab === 'record' && <MedicalRecordPanel patientId={p.id} />}
                {tab === 'treatments' && <TreatmentsPanel patientId={p.id} />}
                {tab === 'payments' && <PaymentsPanel patientId={p.id} />}
              </>
            )}
            <BookingModal open={booking} onClose={() => setBooking(false)} fixedPatient={p} />
          </>
        )}
      </QueryState>
    </div>
  );
}
