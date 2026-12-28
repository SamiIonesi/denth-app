import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Field, Input, Select } from '@/components/ui/field';
import { ConfirmModal, Modal } from '@/components/ui/modal';
import { QueryState } from '@/components/ui/query-state';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useApiMutation, useApiQuery } from '@/lib/queries';
import { useApiForm } from '@/lib/useApiForm';
import { fields } from '@/lib/validation';
import type { AdminInvitation, Clinic } from '@/types/domain';

const ROLES = ['DOCTOR', 'ASSISTANT', 'ADMIN'] as const;

function invitationState(i: AdminInvitation): 'used' | 'expired' | 'active' {
  if (i.usedAt) return 'used';
  return new Date(i.expiresAt) < new Date() ? 'expired' : 'active';
}

function InvitationForm({ clinics, onClose }: { clinics: Clinic[]; onClose: () => void }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const f = fields(t);
  const schema = z
    .object({ email: f.email, role: z.enum(ROLES), clinicId: z.string() })
    .refine((v) => v.role === 'ADMIN' || v.clinicId !== '', { path: ['clinicId'], message: t('validation.required') });
  type Values = z.infer<typeof schema>;
  const { form, submit, serverError, submitting } = useApiForm<Values>({
    schema,
    defaultValues: { email: '', role: 'DOCTOR', clinicId: '' },
    errorMap: { 409: t('admin.invitations.exists') },
    onSubmit: async (v) => {
      const body = { email: v.email, role: v.role, clinicId: v.role === 'ADMIN' ? undefined : Number(v.clinicId) };
      await api('/invitations', { method: 'POST', body });
      await client.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith('/invitations') });
      toast.success(t('admin.invitations.sent'));
      onClose();
    },
  });
  const e = form.formState.errors;
  const role = form.watch('role');
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label={t('common.email')} error={e.email?.message}>{(id) => <Input id={id} type="email" invalid={!!e.email} {...form.register('email')} />}</Field>
      <Field label={t('admin.invitations.role')}>
        {(id) => (
          <Select id={id} {...form.register('role')}>
            {ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
          </Select>
        )}
      </Field>
      {role !== 'ADMIN' && (
        <Field label={t('appointments.clinic')} error={e.clinicId?.message}>
          {(id) => (
            <Select id={id} {...form.register('clinicId')}>
              <option value="">{t('common.choose')}</option>
              {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          )}
        </Field>
      )}
      {serverError && <Alert tone="error">{serverError}</Alert>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onClose}>{t('common.back')}</Button>
        <Button type="submit" loading={submitting}>{t('admin.invitations.send')}</Button>
      </div>
    </form>
  );
}

export function InvitationsPanel() {
  const { t } = useTranslation();
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState<AdminInvitation | null>(null);
  const list = useApiQuery<AdminInvitation[]>('/invitations');
  const clinics = useApiQuery<Clinic[]>('/clinics');
  const revoke = useApiMutation({
    request: (id: number) => api(`/invitations/${id}`, { method: 'DELETE' }),
    invalidate: ['/invitations'],
    successKey: 'admin.invitations.revoked',
    errorMap: { 409: t('admin.invitations.alreadyUsed') },
    onSuccess: () => setRevoking(null),
  });

  const clinicName = (id: number | null) => clinics.data?.find((c) => c.id === id)?.shortName ?? '-';
  const columns: Column<AdminInvitation>[] = [
    { key: 'email', header: t('common.email'), cell: (i) => <span className="font-medium">{i.email}</span> },
    { key: 'role', header: t('admin.invitations.role'), cell: (i) => t(`roles.${i.role}`) },
    { key: 'clinic', header: t('appointments.clinic'), cell: (i) => clinicName(i.clinicId) },
    {
      key: 'state',
      header: t('common.status'),
      cell: (i) => {
        const s = invitationState(i);
        return <Badge tone={s === 'active' ? 'info' : s === 'used' ? 'ok' : 'neutral'}>{t(`admin.invitations.state.${s}`)}</Badge>;
      },
    },
    { key: 'expires', header: t('admin.invitations.expires'), cell: (i) => formatDateTime(i.expiresAt) },
  ];

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" aria-hidden />{t('admin.invitations.new')}</Button>
      </div>
      <QueryState query={list}>
        {(rows) => (
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(i) => i.id}
            actions={(i) =>
              invitationState(i) === 'active' ? (
                <Button size="sm" variant="ghost" onClick={() => setRevoking(i)}>{t('admin.invitations.revoke')}</Button>
              ) : null
            }
          />
        )}
      </QueryState>
      <Modal open={creating} onClose={() => setCreating(false)} title={t('admin.invitations.new')}>
        <InvitationForm clinics={clinics.data ?? []} onClose={() => setCreating(false)} />
      </Modal>
      <ConfirmModal
        open={revoking !== null}
        title={t('admin.invitations.revokeTitle')}
        text={t('admin.invitations.revokeText')}
        confirmLabel={t('admin.invitations.revoke')}
        loading={revoke.isPending}
        onClose={() => setRevoking(null)}
        onConfirm={() => revoking && revoke.mutate(revoking.id)}
      />
    </div>
  );
}
