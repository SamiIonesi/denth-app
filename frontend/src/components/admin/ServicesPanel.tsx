import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { ConfirmModal, Modal } from '@/components/ui/modal';
import { QueryState } from '@/components/ui/query-state';
import { api } from '@/lib/api';
import { useApiMutation, useApiQuery } from '@/lib/queries';
import { useApiForm } from '@/lib/useApiForm';
import type { CatalogService, Specialization } from '@/types/domain';

function ServiceForm({ service, onClose }: { service: CatalogService | null; onClose: () => void }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const specializations = useApiQuery<Specialization[]>('/specializations');
  const req = t('validation.required');
  const schema = z.object({
    name: z.string().trim().min(1, req).max(150),
    description: z.string().trim().min(1, req),
    specializationId: z.string(),
    estimatedDurationMin: z.string().regex(/^\d+$/, t('admin.services.durationInvalid')).refine((v) => Number(v) >= 5 && Number(v) <= 480, t('admin.services.durationInvalid')),
  });
  type Values = z.infer<typeof schema>;
  const { form, submit, serverError, submitting } = useApiForm<Values>({
    schema,
    defaultValues: {
      name: service?.name ?? '',
      description: service?.description ?? '',
      specializationId: service?.specialization ? String(service.specialization.id) : '',
      estimatedDurationMin: service ? String(service.estimatedDurationMin) : '30',
    },
    onSubmit: async (v) => {
      const body = { name: v.name, description: v.description, estimatedDurationMin: Number(v.estimatedDurationMin), specializationId: v.specializationId ? Number(v.specializationId) : undefined };
      if (service) await api(`/medical-services/${service.id}`, { method: 'PATCH', body });
      else await api('/medical-services', { method: 'POST', body });
      await client.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith('/medical-services') });
      toast.success(t('common.saved'));
      onClose();
    },
  });
  const e = form.formState.errors;
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label={t('admin.clinics.name')} error={e.name?.message}>{(id) => <Input id={id} invalid={!!e.name} {...form.register('name')} />}</Field>
      <Field label={t('treatments.description')} error={e.description?.message}>{(id) => <Textarea id={id} rows={3} {...form.register('description')} />}</Field>
      <Field label={t('admin.services.specialization')}>
        {(id) => (
          <Select id={id} {...form.register('specializationId')}>
            <option value="">{t('admin.services.noSpecialization')}</option>
            {specializations.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        )}
      </Field>
      <Field label={t('admin.services.duration')} error={e.estimatedDurationMin?.message}>{(id) => <Input id={id} inputMode="numeric" invalid={!!e.estimatedDurationMin} {...form.register('estimatedDurationMin')} />}</Field>
      {serverError && <Alert tone="error">{serverError}</Alert>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onClose}>{t('common.back')}</Button>
        <Button type="submit" loading={submitting}>{t('common.save')}</Button>
      </div>
    </form>
  );
}

export function ServicesPanel() {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<CatalogService | null | 'new'>(null);
  const [removing, setRemoving] = useState<CatalogService | null>(null);
  const list = useApiQuery<CatalogService[]>('/medical-services');
  const remove = useApiMutation({
    request: (id: number) => api(`/medical-services/${id}`, { method: 'DELETE' }),
    invalidate: ['/medical-services', '/clinics'],
    successKey: 'admin.services.removed',
    errorMap: { 409: t('admin.services.inUse') },
    onSuccess: () => setRemoving(null),
  });

  const columns: Column<CatalogService>[] = [
    { key: 'name', header: t('admin.clinics.name'), cell: (s) => <span className="font-medium">{s.name}</span> },
    { key: 'spec', header: t('admin.services.specialization'), cell: (s) => s.specialization?.name ?? '-' },
    { key: 'duration', header: t('admin.services.duration'), cell: (s) => `${s.estimatedDurationMin} min` },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" aria-hidden />{t('admin.services.new')}</Button>
      </div>
      <QueryState query={list}>
        {(rows) => (
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(s) => s.id}
            actions={(s) => (
              <>
                <Button size="sm" variant="ghost" onClick={() => setEditing(s)}>{t('common.edit')}</Button>
                <Button size="sm" variant="ghost" onClick={() => setRemoving(s)}>{t('common.delete')}</Button>
              </>
            )}
          />
        )}
      </QueryState>
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? t('admin.services.new') : t('admin.services.edit')}>
        <ServiceForm service={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      </Modal>
      <ConfirmModal
        open={removing !== null}
        title={t('admin.services.removeTitle')}
        text={t('admin.services.removeText')}
        confirmLabel={t('common.delete')}
        loading={remove.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </div>
  );
}
