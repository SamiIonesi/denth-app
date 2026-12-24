import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useFieldArray } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/useAuth';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Field, Input, Select } from '@/components/ui/field';
import { ConfirmModal, Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { QueryState } from '@/components/ui/query-state';
import { api } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import { useApiMutation, useApiQuery, usePaged } from '@/lib/queries';
import { useApiForm } from '@/lib/useApiForm';
import type { Order, OrderStatus, StockItem, Supplier } from '@/types/domain';

const PAGE_SIZE = 20;
/** An order moves forward only: sent, confirmed by the supplier, delivered (which adds the quantities to stock). */
const NEXT: Record<OrderStatus, OrderStatus | null> = { SENT: 'CONFIRMED', CONFIRMED: 'DELIVERED', DELIVERED: null };
const orderTotal = (o: Order) => o.items.reduce((sum, i) => sum + i.quantity * Number(i.unitPrice), 0);

function OrderForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const suppliers = useApiQuery<Supplier[]>('/suppliers');
  const stock = usePaged<StockItem>('/stock', { limit: 100 });

  const required = t('validation.required');
  const schema = z.object({
    supplierId: z.string().min(1, required),
    items: z
      .array(
        z.object({
          stockItemId: z.string().min(1, required),
          quantity: z.string().regex(/^[1-9]\d{0,5}$/, t('stock.wholeNumber')),
          unitPrice: z.string().regex(/^\d+([.,]\d{1,2})?$/, t('payments.amountInvalid')),
        }),
      )
      .min(1, t('orders.needItems'))
      .refine((rows) => new Set(rows.map((r) => r.stockItemId)).size === rows.length, t('orders.duplicateItem')),
  });
  type Values = z.infer<typeof schema>;

  const { form, submit, serverError, submitting } = useApiForm<Values>({
    schema,
    defaultValues: { supplierId: '', items: [{ stockItemId: '', quantity: '1', unitPrice: '' }] },
    onSubmit: async (v) => {
      await api('/orders', {
        method: 'POST',
        body: {
          supplierId: Number(v.supplierId),
          items: v.items.map((i) => ({ stockItemId: Number(i.stockItemId), quantity: Number(i.quantity), unitPrice: Number(i.unitPrice.replace(',', '.')) })),
        },
      });
      await client.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith('/orders') });
      toast.success(t('orders.created'));
      onClose();
    },
  });
  const { fields: rows, append, remove } = useFieldArray({ control: form.control, name: 'items' });
  const e = form.formState.errors;

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label={t('orders.supplier')} error={e.supplierId?.message}>
        {(id) => (
          <Select id={id} invalid={!!e.supplierId} {...form.register('supplierId')}>
            <option value="">{t('common.choose')}</option>
            {suppliers.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        )}
      </Field>
      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">{t('orders.items')}</legend>
        {rows.map((row, index) => (
          <div key={row.id} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_5rem_6rem_auto]">
            <Select aria-label={t('stock.name')} className="col-span-2 sm:col-span-1" {...form.register(`items.${index}.stockItemId`)}>
              <option value="">{t('common.choose')}</option>
              {stock.data?.data.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.unit})</option>)}
            </Select>
            <Input aria-label={t('stock.quantity')} inputMode="numeric" placeholder={t('stock.quantity')} {...form.register(`items.${index}.quantity`)} />
            <Input aria-label={t('orders.unitPrice')} inputMode="decimal" placeholder={t('orders.unitPrice')} {...form.register(`items.${index}.unitPrice`)} />
            <Button type="button" variant="ghost" size="icon" aria-label={t('common.delete')} onClick={() => remove(index)}>
              <Trash2 className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        ))}
        {(e.items?.message || e.items?.root?.message) && <p className="text-sm text-signal">{e.items?.message ?? e.items?.root?.message}</p>}
        {e.items?.some?.((r) => r) && <p className="text-sm text-signal">{t('orders.checkRows')}</p>}
        <Button type="button" variant="secondary" size="sm" onClick={() => append({ stockItemId: '', quantity: '1', unitPrice: '' })}>
          <Plus className="h-4 w-4" aria-hidden />
          {t('orders.addItem')}
        </Button>
      </fieldset>
      {serverError && <Alert tone="error">{serverError}</Alert>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onClose}>{t('common.back')}</Button>
        <Button type="submit" loading={submitting}>{t('orders.send')}</Button>
      </div>
    </form>
  );
}

export function OrdersPanel() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [advancing, setAdvancing] = useState<Order | null>(null);
  const list = usePaged<Order>('/orders', { page, limit: PAGE_SIZE });

  const advance = useApiMutation({
    request: (o: Order) => api(`/orders/${o.id}/status`, { method: 'PATCH', body: { status: NEXT[o.status] } }),
    invalidate: ['/orders', '/stock', '/reports'],
    successKey: 'orders.updated',
    errorMap: { 409: t('orders.cannotAdvance') },
    onSuccess: () => setAdvancing(null),
  });

  const columns: Column<Order>[] = [
    { key: 'date', header: t('common.date'), cell: (o) => <span className="font-medium">{formatDate(o.date)}</span> },
    { key: 'supplier', header: t('orders.supplier'), cell: (o) => o.supplier.name },
    { key: 'items', header: t('orders.items'), cell: (o) => o.items.map((i) => `${i.quantity} ${i.stockItem.unit} ${i.stockItem.name}`).join(', ') },
    { key: 'total', header: t('orders.total'), align: 'right', cell: (o) => formatMoney(orderTotal(o)) },
    { key: 'status', header: t('common.status'), cell: (o) => <StatusBadge status={o.status} /> },
  ];

  return (
    <div className="space-y-4">
      {user?.role === 'DOCTOR' && (
        <div className="flex justify-end">
          <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" aria-hidden />{t('orders.new')}</Button>
        </div>
      )}
      <QueryState query={list}>
        {(result) => (
          <>
            <DataTable
              columns={columns}
              rows={result.data}
              rowKey={(o) => o.id}
              actions={(o) => {
                const next = NEXT[o.status];
                return next && <Button size="sm" variant="secondary" onClick={() => setAdvancing(o)}>{t(`orders.mark.${next}`)}</Button>;
              }}
            />
            <Pagination page={page} total={result.total} limit={PAGE_SIZE} onPage={setPage} />
          </>
        )}
      </QueryState>
      <Modal open={creating} onClose={() => setCreating(false)} title={t('orders.new')}>
        <OrderForm onClose={() => setCreating(false)} />
      </Modal>
      <ConfirmModal
        open={advancing !== null}
        title={t('orders.advanceTitle')}
        text={advancing && NEXT[advancing.status] === 'DELIVERED' ? t('orders.deliverText') : t('orders.advanceText')}
        confirmLabel={advancing && NEXT[advancing.status] ? t(`orders.mark.${NEXT[advancing.status]}`) : ''}
        loading={advance.isPending}
        onClose={() => setAdvancing(null)}
        onConfirm={() => advancing && advance.mutate(advancing)}
      />
    </div>
  );
}
