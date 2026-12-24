import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Field, Input } from '@/components/ui/field';
import { ConfirmModal, Modal } from '@/components/ui/modal';
import { QueryState } from '@/components/ui/query-state';
import { api } from '@/lib/api';
import { useApiMutation, useApiQuery } from '@/lib/queries';
import { useApiForm } from '@/lib/useApiForm';
import { fields } from '@/lib/validation';
import type { Supplier } from '@/types/domain';

function SupplierForm({ supplier, onClose }: { supplier: Supplier | null; onClose: () => void }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const f = fields(t);
  const schema = z.object({ name: f.name, phoneNo: f.phone, email: f.email, contactPerson: z.string().trim().max(100) });
  type Values = z.infer<typeof schema>;
  const { form, submit, serverError, submitting } = useApiForm<Values>({
    schema,
    defaultValues: { name: supplier?.name ?? '', phoneNo: supplier?.phoneNo ?? '', email: supplier?.email ?? '', contactPerson: supplier?.contactPerson ?? '' },
    onSubmit: async (v) => {
      const body = { ...v, contactPerson: v.contactPerson || undefined };
      if (supplier) await api(`/suppliers/${supplier.id}`, { method: 'PATCH', body });
      else await api('/suppliers', { method: 'POST', body });
      await client.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith('/suppliers') });
      toast.success(t('common.saved'));
      onClose();
    },
  });
  const e = form.formState.errors;
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label={t('suppliers.name')} error={e.name?.message}>{(id) => <Input id={id} invalid={!!e.name} {...form.register('name')} />}</Field>
      <Field label={t('common.phone')} error={e.phoneNo?.message}>{(id) => <Input id={id} type="tel" invalid={!!e.phoneNo} {...form.register('phoneNo')} />}</Field>
      <Field label={t('common.email')} error={e.email?.message}>{(id) => <Input id={id} type="email" invalid={!!e.email} {...form.register('email')} />}</Field>
      <Field label={t('suppliers.contact')}>{(id) => <Input id={id} {...form.register('contactPerson')} />}</Field>
      {serverError && <Alert tone="error">{serverError}</Alert>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onClose}>{t('common.back')}</Button>
        <Button type="submit" loading={submitting}>{t('common.save')}</Button>
      </div>
    </form>
  );
}

export function SuppliersPanel() {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<Supplier | null | 'new'>(null);
  const [removing, setRemoving] = useState<Supplier | null>(null);
  const list = useApiQuery<Supplier[]>('/suppliers');
  const remove = useApiMutation({
    request: (id: number) => api(`/suppliers/${id}`, { method: 'DELETE' }),
    invalidate: ['/suppliers'],
    successKey: 'suppliers.removed',
    errorMap: { 409: t('suppliers.inUse') },
    onSuccess: () => setRemoving(null),
  });

  const columns: Column<Supplier>[] = [
    { key: 'name', header: t('suppliers.name'), cell: (s) => <span className="font-medium">{s.name}</span> },
    { key: 'contact', header: t('suppliers.contact'), cell: (s) => s.contactPerson ?? '-' },
    { key: 'phone', header: t('common.phone'), cell: (s) => s.phoneNo },
    { key: 'email', header: t('common.email'), cell: (s) => s.email },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" aria-hidden />{t('suppliers.new')}</Button>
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
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? t('suppliers.new') : t('suppliers.edit')}>
        <SupplierForm supplier={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      </Modal>
      <ConfirmModal
        open={removing !== null}
        title={t('suppliers.removeTitle')}
        text={t('suppliers.removeText')}
        confirmLabel={t('common.delete')}
        loading={remove.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </div>
  );
}
