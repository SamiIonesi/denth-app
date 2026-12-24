import { Plus, Trash2 } from 'lucide-react';
import { useFieldArray } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/useAuth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { api } from '@/lib/api';
import { toDateInput, today } from '@/lib/format';
import { useApiForm } from '@/lib/useApiForm';
import { useClinicServices } from '@/lib/useClinicServices';
import type { Treatment } from '@/types/domain';

type Props = { open: boolean; onClose: () => void; patientId: number; treatment?: Treatment | null };

export function TreatmentFormModal({ open, onClose, patientId, treatment }: Props) {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onClose} title={treatment ? t('treatments.edit') : t('treatments.new')}>
      <TreatmentForm onClose={onClose} patientId={patientId} treatment={treatment} />
    </Modal>
  );
}

function TreatmentForm({ onClose, patientId, treatment }: Omit<Props, 'open'>) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const client = useQueryClient();
  const { services } = useClinicServices(user?.doctor?.clinicId, user?.doctor?.specialization?.id);

  const required = t('validation.required');
  const schema = z.object({
    description: z.string().trim().min(1, required).max(2000),
    date: z.string().min(1, required),
    items: z
      .array(z.object({ serviceId: z.string().min(1, required), quantity: z.string().regex(/^[1-9]\d{0,2}$/, t('treatments.quantityInvalid')) }))
      // The API accepts each service once per treatment.
      .refine((items) => new Set(items.map((i) => i.serviceId)).size === items.length, t('treatments.duplicateService')),
  });
  type Values = z.infer<typeof schema>;

  const { form, submit, serverError, submitting } = useApiForm<Values>({
    schema,
    defaultValues: {
      description: treatment?.description ?? '',
      date: treatment ? toDateInput(new Date(treatment.date)) : today(),
      items: treatment?.items.map((i) => ({ serviceId: String(i.clinicMedicalServiceId), quantity: String(i.quantity) })) ?? [],
    },
    errorMap: { 400: t('treatments.rejected'), 409: t('treatments.lockedEdit') },
    onSubmit: async (values) => {
      const items = values.items.map((i) => ({ clinicMedicalServiceId: Number(i.serviceId), quantity: Number(i.quantity) }));
      if (treatment) {
        await api(`/treatments/${treatment.id}`, { method: 'PATCH', body: { description: values.description, date: values.date, items } });
      } else {
        await api('/treatments', { method: 'POST', body: { patientId, description: values.description, date: values.date, items } });
      }
      await client.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith('/treatments') });
      toast.success(t('treatments.saved'));
      onClose();
    },
  });

  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'items' });
  const errors = form.formState.errors;

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label={t('treatments.description')} error={errors.description?.message}>
        {(id) => <Textarea id={id} rows={3} invalid={!!errors.description} {...form.register('description')} />}
      </Field>
      <Field label={t('common.date')} error={errors.date?.message}>
        {(id) => <Input id={id} type="date" {...form.register('date')} />}
      </Field>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">{t('treatments.services')}</legend>
        {fields.map((field, index) => (
          <div key={field.id} className="flex items-start gap-2">
            <Select aria-label={t('appointments.service')} className="flex-1" {...form.register(`items.${index}.serviceId`)}>
              <option value="">{t('common.choose')}</option>
              {services?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.medicalService.name}
                </option>
              ))}
            </Select>
            <Input type="number" min={1} aria-label={t('treatments.quantity')} className="w-20" {...form.register(`items.${index}.quantity`)} />
            <Button type="button" variant="ghost" size="icon" aria-label={t('common.delete')} onClick={() => remove(index)}>
              <Trash2 className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        ))}
        {errors.items?.message && <p className="text-sm text-signal">{errors.items.message}</p>}
        {errors.items?.root?.message && <p className="text-sm text-signal">{errors.items.root.message}</p>}
        <Button type="button" variant="secondary" size="sm" onClick={() => append({ serviceId: '', quantity: '1' })}>
          <Plus className="h-4 w-4" aria-hidden />
          {t('treatments.addService')}
        </Button>
      </fieldset>

      {serverError && <Alert tone="error">{serverError}</Alert>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onClose}>
          {t('common.back')}
        </Button>
        <Button type="submit" loading={submitting}>
          {t('common.save')}
        </Button>
      </div>
    </form>
  );
}
