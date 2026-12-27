import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/useAuth';
import { BookingModal } from '@/components/appointments/BookingModal';
import { RescheduleModal } from '@/components/appointments/RescheduleModal';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Field, Input, Select } from '@/components/ui/field';
import { ConfirmModal } from '@/components/ui/modal';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { QueryState } from '@/components/ui/query-state';
import { api } from '@/lib/api';
import { dayEndIso, dayStartIso, formatDateTime, today } from '@/lib/format';
import { useApiMutation, useApiQuery, usePaged } from '@/lib/queries';
import type { Appointment, AppointmentStatus, Clinic } from '@/types/domain';

const STATUSES: AppointmentStatus[] = ['REQUESTED', 'CONFIRMED', 'COMPLETED', 'CANCELLED'];
const PAGE_SIZE = 20;

export default function AppointmentsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [status, setStatus] = useState('');
  const [clinicId, setClinicId] = useState('');
  const clinics = useApiQuery<Clinic[]>('/clinics');
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [booking, setBooking] = useState(false);
  const [moving, setMoving] = useState<Appointment | null>(null);
  const [cancelling, setCancelling] = useState<Appointment | null>(null);

  const list = usePaged<Appointment>('/appointments', {
    status,
    clinicId: clinicId || undefined,
    from: from ? dayStartIso(from) : undefined,
    to: to ? dayEndIso(to) : undefined,
    page,
    limit: PAGE_SIZE,
  });

  const act = useApiMutation({
    request: ({ id, action }: { id: number; action: 'confirm' | 'cancel' | 'complete' }) =>
      api(`/appointments/${id}/${action}`, { method: 'PATCH' }),
    invalidate: ['/appointments'],
    successKey: 'appointments.updated',
    errorMap: { 409: t('appointments.conflict') },
    onSuccess: () => setCancelling(null),
  });

  const canComplete = user?.role === 'DOCTOR' || user?.role === 'ADMIN';

  const columns: Column<Appointment>[] = [
    { key: 'when', header: t('appointments.when'), cell: (a) => <span className="font-medium">{formatDateTime(a.dateTime)}</span> },
    { key: 'patient', header: t('appointments.patient'), cell: (a) => `${a.patient.firstName} ${a.patient.lastName}` },
    { key: 'service', header: t('appointments.service'), cell: (a) => a.clinicMedicalService.medicalService.name },
    { key: 'doctor', header: t('appointments.doctor'), cell: (a) => `${a.doctor.firstName} ${a.doctor.lastName}` },
    { key: 'clinic', header: t('appointments.clinic'), cell: (a) => a.doctor.clinic.shortName },
    { key: 'status', header: t('common.status'), cell: (a) => <StatusBadge status={a.status} /> },
  ];

  const actions = (a: Appointment) => {
    if (!a.editable) return <span className="text-xs text-ink-soft">{t('appointments.otherClinic')}</span>;
    const open = a.status === 'REQUESTED' || a.status === 'CONFIRMED';
    return (
      <>
        {a.status === 'REQUESTED' && (
          <Button size="sm" loading={act.isPending} onClick={() => act.mutate({ id: a.id, action: 'confirm' })}>
            {t('appointments.confirm')}
          </Button>
        )}
        {a.status === 'CONFIRMED' && canComplete && (
          <Button size="sm" loading={act.isPending} onClick={() => act.mutate({ id: a.id, action: 'complete' })}>
            {t('appointments.complete')}
          </Button>
        )}
        {open && (
          <Button size="sm" variant="secondary" onClick={() => setMoving(a)}>
            {t('appointments.reschedule')}
          </Button>
        )}
        {open && (
          <Button size="sm" variant="ghost" onClick={() => setCancelling(a)}>
            {t('appointments.cancel')}
          </Button>
        )}
      </>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t('appointments.title')}>
        <Button onClick={() => setBooking(true)}>
          <Plus className="h-4 w-4" aria-hidden />
          {t('appointments.new')}
        </Button>
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-4">
        <Field label={t('appointments.clinic')}>
          {(id) => (
            <Select id={id} value={clinicId} onChange={(e) => { setClinicId(e.target.value); setPage(1); }}>
              <option value="">{t('appointments.allClinics')}</option>
              {clinics.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t('common.status')}>
          {(id) => (
            <Select id={id} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="">{t('common.all')}</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`status.${s}`)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t('common.from')}>
          {(id) => <Input id={id} type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />}
        </Field>
        <Field label={t('common.to')}>
          {(id) => <Input id={id} type="date" value={to} min={from} onChange={(e) => { setTo(e.target.value); setPage(1); }} />}
        </Field>
      </div>

      <QueryState query={list}>
        {(result) => (
          <>
            <DataTable columns={columns} rows={result.data} rowKey={(a) => a.id} actions={actions} />
            <Pagination page={page} total={result.total} limit={PAGE_SIZE} onPage={setPage} />
          </>
        )}
      </QueryState>

      <BookingModal open={booking} onClose={() => setBooking(false)} />
      <RescheduleModal appointment={moving} onClose={() => setMoving(null)} />
      <ConfirmModal
        open={cancelling !== null}
        title={t('appointments.cancelTitle')}
        text={t('appointments.cancelText')}
        confirmLabel={t('appointments.cancel')}
        loading={act.isPending}
        onClose={() => setCancelling(null)}
        onConfirm={() => cancelling && act.mutate({ id: cancelling.id, action: 'cancel' })}
      />
    </div>
  );
}
