import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Field, Input, Select } from '@/components/ui/field';
import { ConfirmModal, Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { QueryState } from '@/components/ui/query-state';
import { api } from '@/lib/api';
import { formatDateTime, formatMoney } from '@/lib/format';
import { useApiMutation, usePaged } from '@/lib/queries';
import { useApiForm } from '@/lib/useApiForm';
import { useAuth } from '@/auth/useAuth';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Payment, Treatment } from '@/types/domain';

const PAGE_SIZE = 20;

/** Records a cash or card payment against one treatment (online payments are made by the patient). */
function PaymentForm({ patientId, onClose }: { patientId: number; onClose: () => void }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const treatments = usePaged<Treatment>('/treatments', { patientId, limit: 100 });
  const owing = treatments.data?.data.filter((tr) => Number(tr.totals.balance) > 0) ?? [];

  const required = t('validation.required');
  const schema = z.object({
    treatmentId: z.string().min(1, required),
    amount: z.string().regex(/^\d+([.,]\d{1,2})?$/, t('payments.amountInvalid')),
    method: z.enum(['CASH', 'CARD']),
  });
  type Values = z.infer<typeof schema>;

  const { form, submit, serverError, submitting } = useApiForm<Values>({
    schema,
    defaultValues: { treatmentId: '', amount: '', method: 'CASH' },
    errorMap: { 400: t('payments.rejected'), 409: t('payments.rejected') },
    onSubmit: async (values) => {
      const amount = Number(values.amount.replace(',', '.'));
      await api('/payments', {
        method: 'POST',
        body: { patientId, amount, method: values.method, allocations: [{ treatmentId: Number(values.treatmentId), amount }] },
      });
      await client.invalidateQueries({
        predicate: (q) => ['/payments', '/treatments'].some((p) => String(q.queryKey[0]).startsWith(p)),
      });
      toast.success(t('payments.recorded'));
      onClose();
    },
  });
  const errors = form.formState.errors;

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label={t('payments.treatment')} error={errors.treatmentId?.message}>
        {(id) => (
          <Select
            id={id}
            invalid={!!errors.treatmentId}
            {...form.register('treatmentId', {
              // Suggest the remaining balance of the chosen treatment.
              onChange: (e) => {
                const tr = owing.find((o) => String(o.id) === e.target.value);
                if (tr) form.setValue('amount', tr.totals.balance);
              },
            })}
          >
            <option value="">{t('common.choose')}</option>
            {owing.map((tr) => (
              <option key={tr.id} value={tr.id}>
                {formatDateTime(tr.date)} - {tr.description.slice(0, 40)} ({formatMoney(tr.totals.balance)})
              </option>
            ))}
          </Select>
        )}
      </Field>
      {!treatments.isPending && owing.length === 0 && <Alert tone="info">{t('payments.nothingOwed')}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('payments.amount')} error={errors.amount?.message}>
          {(id) => <Input id={id} inputMode="decimal" invalid={!!errors.amount} {...form.register('amount')} />}
        </Field>
        <Field label={t('payments.method')}>
          {(id) => (
            <Select id={id} {...form.register('method')}>
              <option value="CASH">{t('method.CASH')}</option>
              <option value="CARD">{t('method.CARD')}</option>
            </Select>
          )}
        </Field>
      </div>
      {serverError && <Alert tone="error">{serverError}</Alert>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onClose}>
          {t('common.back')}
        </Button>
        <Button type="submit" loading={submitting}>
          {t('payments.record')}
        </Button>
      </div>
    </form>
  );
}

/** Payment list. With a patient it also lets staff record a payment; without one it is the clinic-wide ledger. */
export function PaymentsPanel({ patientId }: { patientId?: number }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  // Patients only read their own payments; recording and refunding is for clinic staff.
  const isStaff = user?.role !== 'PATIENT';
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [refunding, setRefunding] = useState<Payment | null>(null);
  const list = usePaged<Payment>('/payments', { patientId, page, limit: PAGE_SIZE });

  const refund = useApiMutation({
    request: (id: number) => api(`/payments/${id}/refund`, { method: 'POST' }),
    invalidate: ['/payments', '/treatments'],
    successKey: 'payments.refunded',
    errorMap: { 409: t('payments.cannotRefund') },
    onSuccess: () => setRefunding(null),
  });

  const columns: Column<Payment>[] = [
    { key: 'date', header: t('common.date'), cell: (p) => <span className="font-medium">{formatDateTime(p.date)}</span> },
    ...(patientId || !isStaff ? [] : [{ key: 'patient', header: t('appointments.patient'), cell: (p: Payment) => `${p.patient.firstName} ${p.patient.lastName}` }]),
    { key: 'amount', header: t('payments.amount'), align: 'right', cell: (p) => formatMoney(p.amount) },
    { key: 'method', header: t('payments.method'), cell: (p) => t(`method.${p.method}`) },
    { key: 'for', header: t('payments.for'), cell: (p) => p.allocations.map((a) => a.treatment.description).join(', ').slice(0, 60) },
    { key: 'status', header: t('common.status'), cell: (p) => <StatusBadge status={p.status} /> },
  ];

  return (
    <div className="space-y-4">
      {patientId && (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" aria-hidden />
            {t('payments.record')}
          </Button>
        </div>
      )}
      <QueryState query={list}>
        {(result) => (
          <>
            <DataTable
              columns={columns}
              rows={result.data}
              rowKey={(p) => p.id}
              actions={
                isStaff
                  ? (p) =>
                      p.status === 'COMPLETED' && (
                        <Button size="sm" variant="ghost" onClick={() => setRefunding(p)}>
                          {t('payments.refund')}
                        </Button>
                      )
                  : undefined
              }
            />
            <Pagination page={page} total={result.total} limit={PAGE_SIZE} onPage={setPage} />
          </>
        )}
      </QueryState>
      {patientId && (
        <Modal open={adding} onClose={() => setAdding(false)} title={t('payments.record')}>
          <PaymentForm patientId={patientId} onClose={() => setAdding(false)} />
        </Modal>
      )}
      <ConfirmModal
        open={refunding !== null}
        title={t('payments.refundTitle')}
        text={t('payments.refundText')}
        confirmLabel={t('payments.refund')}
        loading={refund.isPending}
        onClose={() => setRefunding(null)}
        onConfirm={() => refunding && refund.mutate(refunding.id)}
      />
    </div>
  );
}
