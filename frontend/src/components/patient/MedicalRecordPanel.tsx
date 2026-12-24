import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, Textarea } from '@/components/ui/field';
import { Panel } from '@/components/ui/page-header';
import { QueryState } from '@/components/ui/query-state';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useApiQuery } from '@/lib/queries';
import { useApiForm } from '@/lib/useApiForm';
import type { MedicalRecord } from '@/types/domain';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

const schema = z.object({ medicalHistory: z.string().max(10000), allergies: z.string().max(5000) });
type Values = z.infer<typeof schema>;

function RecordForm({ patientId, record }: { patientId: number; record: MedicalRecord['record'] }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const { form, submit, serverError, submitting } = useApiForm<Values>({
    schema,
    defaultValues: { medicalHistory: record.medicalHistory, allergies: record.allergies },
    onSubmit: async (values) => {
      await api(`/medical-records/patient/${patientId}`, { method: 'PUT', body: values });
      await client.invalidateQueries({ queryKey: [`/medical-records/patient/${patientId}`] });
      toast.success(t('common.saved'));
    },
  });

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label={t('record.history')}>{(id) => <Textarea id={id} rows={6} {...form.register('medicalHistory')} />}</Field>
      <Field label={t('record.allergies')} hint={t('record.allergiesHint')}>
        {(id) => <Textarea id={id} rows={3} {...form.register('allergies')} />}
      </Field>
      {serverError && <Alert tone="error">{serverError}</Alert>}
      <div className="flex items-center gap-4">
        <Button type="submit" loading={submitting}>
          {t('common.save')}
        </Button>
        <span className="text-sm text-ink-soft">
          {t('record.updated', { date: formatDateTime(record.updatedAt) })}
        </span>
      </div>
    </form>
  );
}

export function MedicalRecordPanel({ patientId }: { patientId: number }) {
  const { t } = useTranslation();
  const query = useApiQuery<MedicalRecord>(`/medical-records/patient/${patientId}`);
  return (
    <Panel title={t('record.title')}>
      <QueryState query={query}>{(data) => <RecordForm patientId={patientId} record={data.record} />}</QueryState>
    </Panel>
  );
}
