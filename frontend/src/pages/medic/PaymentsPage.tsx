import { useTranslation } from 'react-i18next';
import { PaymentsPanel } from '@/components/patient/PaymentsPanel';
import { PageHeader } from '@/components/ui/page-header';

export default function PaymentsPage() {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <PageHeader title={t('payments.title')} />
      <PaymentsPanel />
    </div>
  );
}
