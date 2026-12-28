import { CalendarPlus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { WaitingListPanel } from '@/components/appointments/WaitingListPanel';
import { RescheduleModal } from '@/components/appointments/RescheduleModal';
import { ReviewModal } from '@/components/appointments/ReviewModal';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { ConfirmModal } from '@/components/ui/modal';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { QueryState } from '@/components/ui/query-state';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useApiMutation, usePaged } from '@/lib/queries';
import type { Appointment } from '@/types/domain';

const PAGE_SIZE = 20;

export default function MyAppointmentsPage() {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const [moving, setMoving] = useState<Appointment | null>(null);
  const [cancelling, setCancelling] = useState<Appointment | null>(null);
  const [reviewing, setReviewing] = useState<Appointment | null>(null);
  const list = usePaged<Appointment>('/appointments', { page, limit: PAGE_SIZE });

  const cancel = useApiMutation({
    request: (id: number) => api(`/appointments/${id}/cancel`, { method: 'PATCH' }),
    invalidate: ['/appointments'],
    successKey: 'myAppointments.cancelled',
    // The clinic's policy: no cancelling too close to the appointment.
    errorMap: { 400: t('appointments.tooLate'), 409: t('appointments.conflict') },
    onSuccess: () => setCancelling(null),
  });

  const columns: Column<Appointment>[] = [
    { key: 'when', header: t('appointments.when'), cell: (a) => <span className="font-medium">{formatDateTime(a.dateTime)}</span> },
    { key: 'service', header: t('appointments.service'), cell: (a) => a.clinicMedicalService.medicalService.name },
    { key: 'doctor', header: t('appointments.doctor'), cell: (a) => `${a.doctor.firstName} ${a.doctor.lastName}` },
    { key: 'status', header: t('common.status'), cell: (a) => <StatusBadge status={a.status} /> },
  ];

  const actions = (a: Appointment) => {
    const open = a.status === 'REQUESTED' || a.status === 'CONFIRMED';
    return (
      <>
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
        {a.status === 'COMPLETED' && (
          <Button size="sm" variant="secondary" onClick={() => setReviewing(a)}>
            {t('myAppointments.review')}
          </Button>
        )}
      </>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t('myAppointments.title')}>
        <Link
          to="/book"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-control bg-spruce px-4 text-sm font-medium text-enamel hover:bg-spruce-deep"
        >
          <CalendarPlus className="h-4 w-4" aria-hidden />
          {t('book.title')}
        </Link>
      </PageHeader>
      <p className="max-w-prose text-sm text-ink-soft">{t('myAppointments.policy')}</p>
      <QueryState query={list}>
        {(result) => (
          <>
            <DataTable columns={columns} rows={result.data} rowKey={(a) => a.id} actions={actions} />
            <Pagination page={page} total={result.total} limit={PAGE_SIZE} onPage={setPage} />
          </>
        )}
      </QueryState>
      <WaitingListPanel />
      <RescheduleModal appointment={moving} onClose={() => setMoving(null)} />
      <ReviewModal appointment={reviewing} onClose={() => setReviewing(null)} />
      <ConfirmModal
        open={cancelling !== null}
        title={t('appointments.cancelTitle')}
        text={t('myAppointments.cancelText')}
        confirmLabel={t('appointments.cancel')}
        loading={cancel.isPending}
        onClose={() => setCancelling(null)}
        onConfirm={() => cancelling && cancel.mutate(cancelling.id)}
      />
    </div>
  );
}
