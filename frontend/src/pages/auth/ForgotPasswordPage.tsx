import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { StatusMessage } from '@/components/layout/StatusMessage';
import { api } from '@/lib/api';
import { useApiForm } from '@/lib/useApiForm';
import { fields } from '@/lib/validation';

export default function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const schema = useMemo(() => z.object({ email: fields(t).email }), [t]);

  const { form, submit, serverError, submitting } = useApiForm({
    schema,
    onSubmit: async ({ email }) => {
      await api('/auth/forgot-password', { method: 'POST', auth: false, body: { email } });
      setSentTo(email);
    },
  });
  const {
    register,
    formState: { errors },
  } = form;

  if (sentTo) {
    return (
      <AuthLayout title={t('forgot.doneTitle')}>
        <StatusMessage
          tone="success"
          title={t('forgot.doneTitle')}
          text={t('forgot.doneText', { email: sentTo })}
        >
          <Link to="/login" className="inline-block font-medium text-spruce underline underline-offset-4">
            {t('common.backToLogin')}
          </Link>
        </StatusMessage>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t('forgot.title')} subtitle={t('forgot.subtitle')}>
      <form onSubmit={submit} noValidate className="space-y-5">
        {serverError && <Alert tone="error">{serverError}</Alert>}
        <Field label={t('common.email')} error={errors.email?.message}>
          {(id, d) => (
            <Input
              id={id}
              type="email"
              autoComplete="email"
              invalid={!!errors.email}
              aria-describedby={d}
              {...register('email')}
            />
          )}
        </Field>
        <Button type="submit" className="w-full" loading={submitting}>
          {t('forgot.submit')}
        </Button>
      </form>
      <p className="mt-6 text-sm">
        <Link to="/login" className="font-medium text-spruce underline underline-offset-4">
          {t('common.backToLogin')}
        </Link>
      </p>
    </AuthLayout>
  );
}
