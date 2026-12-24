import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, PasswordInput } from '@/components/ui/field';
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher';
import { api } from '@/lib/api';
import { useApiForm } from '@/lib/useApiForm';
import { fields } from '@/lib/validation';

function ChangePasswordForm() {
  const { t } = useTranslation();
  const schema = useMemo(() => {
    const f = fields(t);
    return z.object({ currentPassword: f.currentPassword, newPassword: f.password });
  }, [t]);

  const { form, submit, serverError, submitting } = useApiForm({
    schema,
    defaultValues: { currentPassword: '', newPassword: '' },
    onSubmit: async (values) => {
      await api('/auth/change-password', { method: 'POST', body: values });
      toast.success(t('settings.passwordDone'));
      form.reset();
    },
    errorMap: { 400: t('settings.wrongPassword') },
  });
  const {
    register,
    formState: { errors },
  } = form;

  return (
    <form onSubmit={submit} noValidate className="max-w-sm space-y-5">
      {serverError && <Alert tone="error">{serverError}</Alert>}
      <Field label={t('common.currentPassword')} error={errors.currentPassword?.message}>
        {(id, d) => (
          <PasswordInput
            id={id}
            autoComplete="current-password"
            invalid={!!errors.currentPassword}
            aria-describedby={d}
            {...register('currentPassword')}
          />
        )}
      </Field>
      <Field
        label={t('common.newPassword')}
        error={errors.newPassword?.message}
        hint={t('validation.passwordMin')}
      >
        {(id, d) => (
          <PasswordInput
            id={id}
            autoComplete="new-password"
            invalid={!!errors.newPassword}
            aria-describedby={d}
            {...register('newPassword')}
          />
        )}
      </Field>
      <Button type="submit" loading={submitting}>
        {t('common.save')}
      </Button>
    </form>
  );
}

export default function SettingsPage() {
  const { t } = useTranslation();
  return (
    <div className="space-y-10">
      <h1 className="text-3xl font-semibold">{t('settings.title')}</h1>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t('settings.languageTitle')}</h2>
        <LanguageSwitcher />
      </section>
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">{t('settings.passwordTitle')}</h2>
        <ChangePasswordForm />
      </section>
    </div>
  );
}
