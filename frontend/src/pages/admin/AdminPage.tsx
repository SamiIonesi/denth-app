import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AuditPanel } from '@/components/admin/AuditPanel';
import { ClinicsPanel } from '@/components/admin/ClinicsPanel';
import { InvitationsPanel } from '@/components/admin/InvitationsPanel';
import { PricesPanel } from '@/components/admin/PricesPanel';
import { ServicesPanel } from '@/components/admin/ServicesPanel';
import { UsersPanel } from '@/components/admin/UsersPanel';
import { PageHeader } from '@/components/ui/page-header';
import { Tabs } from '@/components/ui/tabs';

type Tab = 'invitations' | 'users' | 'clinics' | 'services' | 'prices' | 'audit';
const TABS: Tab[] = ['invitations', 'users', 'clinics', 'services', 'prices', 'audit'];

export default function AdminPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('invitations');
  return (
    <div className="space-y-6">
      <PageHeader title={t('admin.title')} />
      <Tabs value={tab} onChange={setTab} tabs={TABS.map((id) => ({ id, label: t(`admin.tab.${id}`) }))} />
      {tab === 'invitations' && <InvitationsPanel />}
      {tab === 'users' && <UsersPanel />}
      {tab === 'clinics' && <ClinicsPanel />}
      {tab === 'services' && <ServicesPanel />}
      {tab === 'prices' && <PricesPanel />}
      {tab === 'audit' && <AuditPanel />}
    </div>
  );
}
