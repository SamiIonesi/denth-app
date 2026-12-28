import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Field, Input, Select } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { QueryState } from '@/components/ui/query-state';
import { dayEndIso, dayStartIso, formatDateTime } from '@/lib/format';
import { usePaged } from '@/lib/queries';
import type { AuditEntry } from '@/types/domain';

const PAGE_SIZE = 20;
const ACTIONS = ['CREATE', 'UPDATE', 'DELETE'] as const;
const ENTITIES = [
  'Appointment', 'Clinic', 'ClinicMedicalService', 'ClinicSchedule', 'Doctor', 'DoctorAvailability', 'DoctorTimeOff',
  'AccountInvitation', 'MedicalDocument', 'MedicalRecord', 'MedicalService', 'Order', 'Patient', 'Payment', 'Review',
  'StockItem', 'Supplier', 'Treatment', 'User', 'WaitingListEntry',
];
const tone = { CREATE: 'ok', UPDATE: 'info', DELETE: 'danger' } as const;

/** The audit trail (who changed what, with the values before and after), read-only. */
export function AuditPanel() {
  const { t } = useTranslation();
  const [action, setAction] = useState('');
  const [entity, setEntity] = useState('');
  const [userId, setUserId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<AuditEntry | null>(null);
  const list = usePaged<AuditEntry>('/audit', {
    action: action || undefined,
    entity: entity || undefined,
    userId: /^\d+$/.test(userId) ? userId : undefined,
    from: from ? dayStartIso(from) : undefined,
    to: to ? dayEndIso(to) : undefined,
    page,
    limit: PAGE_SIZE,
  });
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  const columns: Column<AuditEntry>[] = [
    { key: 'time', header: t('admin.audit.time'), cell: (a) => <span className="font-medium">{formatDateTime(a.timestamp)}</span> },
    { key: 'user', header: t('admin.audit.user'), cell: (a) => (a.userId ? `#${a.userId}` : t('admin.audit.system')) },
    { key: 'action', header: t('admin.audit.action'), cell: (a) => <Badge tone={tone[a.action]}>{t(`admin.audit.actions.${a.action}`)}</Badge> },
    { key: 'entity', header: t('admin.audit.entity'), cell: (a) => `${a.affectedEntity} #${a.affectedEntityId}` },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Field label={t('admin.audit.action')}>
          {(id) => (
            <Select id={id} value={action} onChange={(e) => reset(setAction)(e.target.value)}>
              <option value="">{t('common.all')}</option>
              {ACTIONS.map((a) => <option key={a} value={a}>{t(`admin.audit.actions.${a}`)}</option>)}
            </Select>
          )}
        </Field>
        <Field label={t('admin.audit.entity')}>
          {(id) => (
            <Select id={id} value={entity} onChange={(e) => reset(setEntity)(e.target.value)}>
              <option value="">{t('common.all')}</option>
              {ENTITIES.map((e) => <option key={e} value={e}>{e}</option>)}
            </Select>
          )}
        </Field>
        <Field label={t('admin.audit.userId')}>
          {(id) => <Input id={id} inputMode="numeric" value={userId} onChange={(e) => reset(setUserId)(e.target.value)} />}
        </Field>
        <Field label={t('common.from')}>
          {(id) => <Input id={id} type="date" value={from} onChange={(e) => reset(setFrom)(e.target.value)} />}
        </Field>
        <Field label={t('common.to')}>
          {(id) => <Input id={id} type="date" value={to} onChange={(e) => reset(setTo)(e.target.value)} />}
        </Field>
      </div>
      <QueryState query={list}>
        {(result) => (
          <>
            <DataTable
              columns={columns}
              rows={result.data}
              rowKey={(a) => a.id}
              actions={(a) => (
                <Button size="sm" variant="ghost" onClick={() => setOpen(a)}>
                  {t('admin.audit.details')}
                </Button>
              )}
            />
            <Pagination page={page} total={result.total} limit={PAGE_SIZE} onPage={setPage} />
          </>
        )}
      </QueryState>
      <Modal open={open !== null} onClose={() => setOpen(null)} title={open ? `${open.affectedEntity} #${open.affectedEntityId}` : ''}>
        {open && (
          <div className="space-y-4">
            {(['oldValue', 'newValue'] as const).map((key) => (
              <div key={key}>
                <h3 className="mb-1 text-sm font-medium">{t(`admin.audit.${key}`)}</h3>
                <pre className="max-h-64 overflow-auto rounded-control bg-mist/50 p-3 text-xs">
                  {open[key] === null ? '-' : JSON.stringify(open[key], null, 2)}
                </pre>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
