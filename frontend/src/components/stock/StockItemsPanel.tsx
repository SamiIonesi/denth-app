import { AlertTriangle, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/useAuth';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Field, Input, Select } from '@/components/ui/field';
import { ConfirmModal, Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { QueryState } from '@/components/ui/query-state';
import { api } from '@/lib/api';
import { useApiMutation, usePaged } from '@/lib/queries';
import { useApiForm } from '@/lib/useApiForm';
import { useDebounced } from '@/lib/useDebounced';
import { STOCK_CATEGORIES, type StockItem } from '@/types/domain';

const PAGE_SIZE = 20;

function ItemForm({ item, onClose }: { item: StockItem | null; onClose: () => void }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const required = t('validation.required');
  const whole = t('stock.wholeNumber');
  const schema = z.object({
    name: z.string().trim().min(1, required).max(150),
    category: z.enum(STOCK_CATEGORIES),
    unit: z.string().trim().min(1, required).max(30),
    quantity: z.string().regex(/^\d+$/, whole),
    minimumQuantity: z.string().regex(/^\d+$/, whole),
  });
  type Values = z.infer<typeof schema>;

  const { form, submit, serverError, submitting } = useApiForm<Values>({
    schema,
    defaultValues: {
      name: item?.name ?? '',
      category: item?.category ?? 'MATERIAL',
      unit: item?.unit ?? '',
      quantity: String(item?.quantity ?? 0),
      minimumQuantity: String(item?.minimumQuantity ?? 0),
    },
    onSubmit: async (v) => {
      // The quantity of an existing item changes only through "adjust", which keeps the reason on record.
      const body = { name: v.name, category: v.category, unit: v.unit, minimumQuantity: Number(v.minimumQuantity) };
      if (item) await api(`/stock/${item.id}`, { method: 'PATCH', body });
      else await api('/stock', { method: 'POST', body: { ...body, quantity: Number(v.quantity) } });
      await client.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith('/stock') });
      toast.success(t('common.saved'));
      onClose();
    },
  });
  const e = form.formState.errors;

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label={t('stock.name')} error={e.name?.message}>{(id) => <Input id={id} invalid={!!e.name} {...form.register('name')} />}</Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('stock.category')}>
          {(id) => (
            <Select id={id} {...form.register('category')}>
              {STOCK_CATEGORIES.map((c) => <option key={c} value={c}>{t(`category.${c}`)}</option>)}
            </Select>
          )}
        </Field>
        <Field label={t('stock.unit')} error={e.unit?.message} hint={t('stock.unitHint')}>
          {(id) => <Input id={id} invalid={!!e.unit} {...form.register('unit')} />}
        </Field>
        {!item && (
          <Field label={t('stock.quantity')} error={e.quantity?.message}>
            {(id) => <Input id={id} inputMode="numeric" invalid={!!e.quantity} {...form.register('quantity')} />}
          </Field>
        )}
        <Field label={t('stock.minimum')} error={e.minimumQuantity?.message} hint={t('stock.minimumHint')}>
          {(id) => <Input id={id} inputMode="numeric" invalid={!!e.minimumQuantity} {...form.register('minimumQuantity')} />}
        </Field>
      </div>
      {serverError && <Alert tone="error">{serverError}</Alert>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onClose}>{t('common.back')}</Button>
        <Button type="submit" loading={submitting}>{t('common.save')}</Button>
      </div>
    </form>
  );
}

function AdjustForm({ item, onClose }: { item: StockItem; onClose: () => void }) {
  const { t } = useTranslation();
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState('');
  const change = Number(delta);
  const valid = Number.isInteger(change) && change !== 0 && item.quantity + change >= 0;
  const mutation = useApiMutation({
    request: () => api(`/stock/${item.id}/adjust`, { method: 'PATCH', body: { delta: change, ...(reason ? { reason } : {}) } }),
    invalidate: ['/stock', '/reports'],
    successKey: 'stock.adjusted',
    errorMap: { 409: t('stock.negative'), 400: t('stock.negative') },
    onSuccess: onClose,
  });
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-soft">{t('stock.current', { count: item.quantity, unit: item.unit })}</p>
      <Field label={t('stock.delta')} hint={t('stock.deltaHint')}>
        {(id) => <Input id={id} inputMode="numeric" value={delta} onChange={(e) => setDelta(e.target.value)} />}
      </Field>
      <Field label={t('stock.reason')}>{(id) => <Input id={id} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose}>{t('common.back')}</Button>
        <Button disabled={!valid} loading={mutation.isPending} onClick={() => mutation.mutate()}>{t('stock.apply')}</Button>
      </div>
    </div>
  );
}

export function StockItemsPanel() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [lowStock, setLowStock] = useState(false);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<StockItem | null | 'new'>(null);
  const [adjusting, setAdjusting] = useState<StockItem | null>(null);
  const [removing, setRemoving] = useState<StockItem | null>(null);
  const query = useDebounced(search);
  const list = usePaged<StockItem>('/stock', { search: query, category, lowStock: lowStock || undefined, page, limit: PAGE_SIZE });
  const reset = () => setPage(1);

  const remove = useApiMutation({
    request: (id: number) => api(`/stock/${id}`, { method: 'DELETE' }),
    invalidate: ['/stock'],
    successKey: 'stock.removed',
    errorMap: { 409: t('stock.inUse') },
    onSuccess: () => setRemoving(null),
  });

  const low = (i: StockItem) => i.quantity <= i.minimumQuantity;
  const columns: Column<StockItem>[] = [
    { key: 'name', header: t('stock.name'), cell: (i) => <span className="font-medium">{i.name}</span> },
    { key: 'category', header: t('stock.category'), cell: (i) => t(`category.${i.category}`) },
    {
      key: 'qty',
      header: t('stock.quantity'),
      align: 'right',
      cell: (i) => (
        <span className="inline-flex items-center gap-2 tabular-nums">
          {low(i) && <Badge tone="warn"><AlertTriangle className="mr-1 h-3 w-3" aria-hidden />{t('stock.low')}</Badge>}
          {i.quantity} {i.unit}
        </span>
      ),
    },
    { key: 'min', header: t('stock.minimum'), align: 'right', cell: (i) => <span className="tabular-nums">{i.minimumQuantity}</span> },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Input className="max-w-xs" type="search" placeholder={t('stock.search')} aria-label={t('stock.search')} value={search} onChange={(e) => { setSearch(e.target.value); reset(); }} />
        <Select aria-label={t('stock.category')} className="w-auto" value={category} onChange={(e) => { setCategory(e.target.value); reset(); }}>
          <option value="">{t('common.all')}</option>
          {STOCK_CATEGORIES.map((c) => <option key={c} value={c}>{t(`category.${c}`)}</option>)}
        </Select>
        <label className="flex h-11 items-center gap-2 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-spruce" checked={lowStock} onChange={(e) => { setLowStock(e.target.checked); reset(); }} />
          {t('stock.onlyLow')}
        </label>
        {user?.role === 'DOCTOR' && (
          <Button className="ml-auto" onClick={() => setEditing('new')}>
            <Plus className="h-4 w-4" aria-hidden />
            {t('stock.new')}
          </Button>
        )}
      </div>

      <QueryState query={list}>
        {(result) => (
          <>
            <DataTable
              columns={columns}
              rows={result.data}
              rowKey={(i) => i.id}
              actions={(i) => (
                <>
                  <Button size="sm" variant="secondary" onClick={() => setAdjusting(i)}>{t('stock.adjust')}</Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(i)}>{t('common.edit')}</Button>
                  <Button size="sm" variant="ghost" onClick={() => setRemoving(i)}>{t('common.delete')}</Button>
                </>
              )}
            />
            <Pagination page={page} total={result.total} limit={PAGE_SIZE} onPage={setPage} />
          </>
        )}
      </QueryState>

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? t('stock.new') : t('stock.edit')}>
        <ItemForm item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      </Modal>
      <Modal open={adjusting !== null} onClose={() => setAdjusting(null)} title={t('stock.adjust')}>
        {adjusting && <AdjustForm item={adjusting} onClose={() => setAdjusting(null)} />}
      </Modal>
      <ConfirmModal
        open={removing !== null}
        title={t('stock.removeTitle')}
        text={t('stock.removeText')}
        confirmLabel={t('common.delete')}
        loading={remove.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </div>
  );
}
