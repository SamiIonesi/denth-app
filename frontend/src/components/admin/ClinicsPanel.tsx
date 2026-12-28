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
import { useApiMutation, useApiQuery } from '@/lib/queries';
import { useApiForm } from '@/lib/useApiForm';
import { fields } from '@/lib/validation';
import type { City, ClinicFull } from '@/types/domain';

function ClinicForm({ clinic, onClose }: { clinic: ClinicFull | null; onClose: () => void }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const cities = useApiQuery<City[]>('/geo/cities');
  const f = fields(t);
  const req = t('validation.required');
  const schema = z.object({
    shortName: z.string().trim().min(1, req).max(10),
    name: z.string().trim().min(1, req).max(150),
    cityId: z.string().min(1, req),
    street: z.string().trim().min(1, req).max(150),
    streetNo: z.string().trim().min(1, req).max(10),
    postalCode: z.string().trim().min(1, req).max(10),
    phoneNo: f.phone,
    email: f.email,
  });
  type Values = z.infer<typeof schema>;
  const { form, submit, serverError, submitting } = useApiForm<Values>({
    schema,
    defaultValues: {
      shortName: clinic?.shortName ?? '',
      name: clinic?.name ?? '',
      cityId: clinic ? String(clinic.city.id) : '',
      street: clinic?.street ?? '',
      streetNo: clinic?.streetNo ?? '',
      postalCode: clinic?.postalCode ?? '',
      phoneNo: clinic?.phoneNo ?? '',
      email: clinic?.email ?? '',
    },
    errorMap: { 409: t('admin.clinics.exists') },
    onSubmit: async (v) => {
      const body = { ...v, cityId: Number(v.cityId) };
      if (clinic) await api(`/clinics/${clinic.id}`, { method: 'PATCH', body });
      else await api('/clinics', { method: 'POST', body });
      await client.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith('/clinics') });
      toast.success(t('common.saved'));
      onClose();
    },
  });
  const e = form.formState.errors;
  const text = (name: keyof Values, label: string, type = 'text') => (
    <Field label={label} error={e[name]?.message}>{(id) => <Input id={id} type={type} invalid={!!e[name]} {...form.register(name)} />}</Field>
  );
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {text('name', t('admin.clinics.name'))}
      {text('shortName', t('admin.clinics.shortName'))}
      <Field label={t('patients.city')} error={e.cityId?.message}>
        {(id) => (
          <Select id={id} {...form.register('cityId')}>
            <option value="">{t('common.choose')}</option>
            {cities.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-2">{text('street', t('admin.clinics.street'))}</div>
        {text('streetNo', t('admin.clinics.streetNo'))}
      </div>
      {text('postalCode', t('admin.clinics.postalCode'))}
      {text('phoneNo', t('common.phone'), 'tel')}
      {text('email', t('common.email'), 'email')}
      {serverError && <Alert tone="error">{serverError}</Alert>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onClose}>{t('common.back')}</Button>
        <Button type="submit" loading={submitting}>{t('common.save')}</Button>
      </div>
    </form>
  );
}

export function ClinicsPanel() {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<ClinicFull | null | 'new'>(null);
  const [removing, setRemoving] = useState<ClinicFull | null>(null);
  const list = useApiQuery<ClinicFull[]>('/clinics');
  const remove = useApiMutation({
    request: (id: number) => api(`/clinics/${id}`, { method: 'DELETE' }),
    invalidate: ['/clinics'],
    successKey: 'admin.clinics.removed',
    errorMap: { 409: t('admin.clinics.inUse') },
    onSuccess: () => setRemoving(null),
  });

  const columns: Column<ClinicFull>[] = [
    { key: 'name', header: t('admin.clinics.name'), cell: (c) => <span className="font-medium">{c.name}</span> },
    { key: 'short', header: t('admin.clinics.shortName'), cell: (c) => c.shortName },
    { key: 'city', header: t('patients.city'), cell: (c) => c.city.name },
    { key: 'address', header: t('admin.clinics.street'), cell: (c) => `${c.street} ${c.streetNo}` },
    { key: 'phone', header: t('common.phone'), cell: (c) => c.phoneNo },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" aria-hidden />{t('admin.clinics.new')}</Button>
      </div>
      <QueryState query={list}>
        {(rows) => (
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(c) => c.id}
            actions={(c) => (
              <>
                <Button size="sm" variant="ghost" onClick={() => setEditing(c)}>{t('common.edit')}</Button>
                <Button size="sm" variant="ghost" onClick={() => setRemoving(c)}>{t('common.delete')}</Button>
              </>
            )}
          />
        )}
      </QueryState>
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? t('admin.clinics.new') : t('admin.clinics.edit')}>
        <ClinicForm clinic={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      </Modal>
      <ConfirmModal
        open={removing !== null}
        title={t('admin.clinics.removeTitle')}
        text={t('admin.clinics.removeText')}
        confirmLabel={t('common.delete')}
        loading={remove.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </div>
  );
}
