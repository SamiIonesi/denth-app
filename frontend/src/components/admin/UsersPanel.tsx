import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/useAuth';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Field, Input, Select } from '@/components/ui/field';
import { ConfirmModal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { QueryState } from '@/components/ui/query-state';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useApiMutation, usePaged } from '@/lib/queries';
import type { AdminUser } from '@/types/domain';

const PAGE_SIZE = 20;
const ROLES = ['PATIENT', 'DOCTOR', 'ASSISTANT', 'ADMIN'] as const;

export function UsersPanel() {
  const { t } = useTranslation();
  const { user: me } = useAuth();
  const [role, setRole] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<AdminUser | null>(null);
  const list = usePaged<AdminUser>('/users', { role: role || undefined, search: search || undefined, page, limit: PAGE_SIZE });
  const toggle = useApiMutation({
    request: (u: AdminUser) => api(`/users/${u.id}/active`, { method: 'PATCH', body: { active: !u.active } }),
    invalidate: ['/users'],
    successKey: 'admin.users.updated',
    onSuccess: () => setTarget(null),
  });

  const columns: Column<AdminUser>[] = [
    { key: 'email', header: t('common.email'), cell: (u) => <span className="font-medium">{u.email}</span> },
    { key: 'role', header: t('admin.invitations.role'), cell: (u) => t(`roles.${u.role}`) },
    { key: 'verified', header: t('home.status'), cell: (u) => (u.emailVerified ? t('home.verified') : t('home.notVerified')) },
    { key: 'state', header: t('common.status'), cell: (u) => <Badge tone={u.active ? 'ok' : 'neutral'}>{t(u.active ? 'admin.users.active' : 'admin.users.inactive')}</Badge> },
    { key: 'created', header: t('admin.users.created'), cell: (u) => formatDateTime(u.createdAt) },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('admin.invitations.role')}>
          {(id) => (
            <Select id={id} value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}>
              <option value="">{t('common.all')}</option>
              {ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
            </Select>
          )}
        </Field>
        <Field label={t('admin.users.search')}>
          {(id) => <Input id={id} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />}
        </Field>
      </div>
      <QueryState query={list}>
        {(result) => (
          <>
            <DataTable
              columns={columns}
              rows={result.data}
              rowKey={(u) => u.id}
              actions={(u) =>
                u.id === me?.id ? null : (
                  <Button size="sm" variant="ghost" onClick={() => setTarget(u)}>
                    {t(u.active ? 'admin.users.deactivate' : 'admin.users.activate')}
                  </Button>
                )
              }
            />
            <Pagination page={page} total={result.total} limit={PAGE_SIZE} onPage={setPage} />
          </>
        )}
      </QueryState>
      <ConfirmModal
        open={target !== null}
        title={t(target?.active ? 'admin.users.deactivateTitle' : 'admin.users.activateTitle')}
        text={t(target?.active ? 'admin.users.deactivateText' : 'admin.users.activateText')}
        confirmLabel={t(target?.active ? 'admin.users.deactivate' : 'admin.users.activate')}
        loading={toggle.isPending}
        onClose={() => setTarget(null)}
        onConfirm={() => target && toggle.mutate(target)}
      />
    </div>
  );
}
