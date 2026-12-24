import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui/page-header';
import { Tabs } from '@/components/ui/tabs';
import { OrdersPanel } from '@/components/stock/OrdersPanel';
import { StockItemsPanel } from '@/components/stock/StockItemsPanel';
import { SuppliersPanel } from '@/components/stock/SuppliersPanel';

type Tab = 'items' | 'orders' | 'suppliers';

export default function StockPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('items');
  return (
    <div className="space-y-6">
      <PageHeader title={t('stock.title')} />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'items', label: t('stock.items') },
          { id: 'orders', label: t('orders.title') },
          { id: 'suppliers', label: t('suppliers.title') },
        ]}
      />
      {tab === 'items' && <StockItemsPanel />}
      {tab === 'orders' && <OrdersPanel />}
      {tab === 'suppliers' && <SuppliersPanel />}
    </div>
  );
}
