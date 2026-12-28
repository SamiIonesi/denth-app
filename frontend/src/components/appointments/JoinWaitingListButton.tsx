import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useApiMutation } from '@/lib/queries';

type Props = { doctorId: number; serviceId: number; date: string };

/** Shown when a day is full: the patient asks to be told if a slot of that doctor opens up. */
export function JoinWaitingListButton({ doctorId, serviceId, date }: Props) {
  const { t } = useTranslation();
  const join = useApiMutation({
    request: () =>
      api('/waiting-list', { method: 'POST', body: { doctorId, clinicMedicalServiceId: serviceId, date } }),
    invalidate: ['/waiting-list'],
    successKey: 'waiting.joined',
    errorMap: { 409: t('waiting.conflict') },
  });
  return (
    <div className="space-y-2">
      <p className="text-sm text-ink-soft">{t('waiting.hint')}</p>
      <Button variant="secondary" size="sm" loading={join.isPending} onClick={() => join.mutate()}>
        {t('waiting.join')}
      </Button>
    </div>
  );
}
