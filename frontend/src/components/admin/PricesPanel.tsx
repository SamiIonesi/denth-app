import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Field, Input, Select } from '@/components/ui/field';
import { ConfirmModal, Modal } from '@/components/ui/modal';
import { QueryState } from '@/components/ui/query-state';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { useApiMutation, useApiQuery } from '@/lib/queries';
import { useApiForm } from '@/lib/useApiForm';
import type { CatalogService, Clinic, ClinicService } from '@/types/domain';

type Editing = { service: { id: number; name: string } | null; price: string };

/** Adds a service to the clinic (service picker shown) or changes the price of one already listed. */
function PriceForm({ clinicId, editing, available, onClose }: { clinicId: number; editing: Editing; available: CatalogService[]; onClose: () => void }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const schema = z.object({
    serviceId: z.string().min(1, t('validation.required')),
    price: z.string().trim().regex(/^\d+([.,]\d{1,2})?$/, t('payments.amountInvalid')),
  });
  type Values = z.infer<typeof schema>;
  const { form, submit, serverError, submitting } = useApiForm<Values>({
    schema,
    defaultValues: { serviceId: editing.service ? String(editing.service.id) : '', price: editing.price },
    onSubmit: async (v) => {
      await api(`/clinics/${clinicId}/services/${v.serviceId}`, { method: 'PUT', body: { price: Number(v.price.replace(',', '.')) } });
      await client.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith('/clinics') });
      toast.success(t('common.saved'));
      onClose();
    },
  });
  const e = form.formState.errors;
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {editing.service ? (
        <p className="font-medium">{editing.service.name}</p>
      ) : (
        <Field label={t('appointments.service')} error={e.serviceId?.message}>
          {(id) => (
            <Select id={id} {...form.register('serviceId')}>
              <option value="">{t('common.choose')}</option>
              {available.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          )}
        </Field>
      )}
      <Field label={t('admin.prices.price')} error={e.price?.message}>{(id) => <Input id={id} inputMode="decimal" invalid={!!e.price} {...form.register('price')} />}</Field>
      {serverError && <Alert tone="error">{serverError}</Alert>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onClose}>{t('common.back')}</Button>
        <Button type="submit" loading={submitting}>{t('common.save')}</Button>
      </div>
    </form>
  );
}

export function PricesPanel() {
  const { t } = useTranslation();
  const [clinicId, setClinicId] = useState(0);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [removing, setRemoving] = useState<ClinicService | null>(null);
  const clinics = useApiQuery<Clinic[]>('/clinics');
  const catalog = useApiQuery<CatalogService[]>('/medical-services');
  const prices = useApiQuery<ClinicService[]>(`/clinics/${clinicId}/services`, undefined, clinicId !== 0);
  const remove = useApiMutation({
    request: (serviceId: number) => api(`/clinics/${clinicId}/services/${serviceId}`, { method: 'DELETE' }),
    invalidate: ['/clinics'],
    successKey: 'admin.prices.removed',
    errorMap: { 409: t('admin.prices.inUse') },
    onSuccess: () => setRemoving(null),
  });

  const listed = new Set(prices.data?.map((p) => p.medicalService.id));
  const available = catalog.data?.filter((s) => !listed.has(s.id)) ?? [];
  const columns: Column<ClinicService>[] = [
    { key: 'name', header: t('appointments.service'), cell: (p) => <span className="font-medium">{p.medicalService.name}</span> },
    { key: 'duration', header: t('admin.services.duration'), cell: (p) => `${p.medicalService.estimatedDurationMin} min` },
    { key: 'price', header: t('admin.prices.price'), cell: (p) => formatMoney(p.price), align: 'right' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="sm:w-72">
          <Field label={t('appointments.clinic')}>
            {(id) => (
              <Select id={id} value={clinicId} onChange={(e) => setClinicId(Number(e.target.value))}>
                <option value={0}>{t('common.choose')}</option>
                {clinics.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            )}
          </Field>
        </div>
        {clinicId !== 0 && (
          <Button onClick={() => setEditing({ service: null, price: '' })} disabled={available.length === 0}>
            <Plus className="h-4 w-4" aria-hidden />{t('admin.prices.add')}
          </Button>
        )}
      </div>
      {clinicId === 0 ? (
        <Alert tone="info">{t('admin.prices.pick')}</Alert>
      ) : (
        <QueryState query={prices}>
          {(rows) => (
            <DataTable
              columns={columns}
              rows={rows}
              rowKey={(p) => p.id}
              actions={(p) => (
                <>
                  <Button size="sm" variant="ghost" onClick={() => setEditing({ service: { id: p.medicalService.id, name: p.medicalService.name }, price: String(p.price) })}>{t('admin.prices.change')}</Button>
                  <Button size="sm" variant="ghost" onClick={() => setRemoving(p)}>{t('common.delete')}</Button>
                </>
              )}
            />
          )}
        </QueryState>
      )}
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing?.service ? t('admin.prices.change') : t('admin.prices.add')}>
        {editing && <PriceForm clinicId={clinicId} editing={editing} available={available} onClose={() => setEditing(null)} />}
      </Modal>
      <ConfirmModal
        open={removing !== null}
        title={t('admin.prices.removeTitle')}
        text={t('admin.prices.removeText')}
        confirmLabel={t('common.delete')}
        loading={remove.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing.medicalService.id)}
      />
    </div>
  );
}
