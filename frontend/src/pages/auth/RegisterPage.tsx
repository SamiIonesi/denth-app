import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input, PasswordInput } from '@/components/ui/field';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { StatusMessage } from '@/components/layout/StatusMessage';
import { api } from '@/lib/api';
import { useApiForm } from '@/lib/useApiForm';
import { fields } from '@/lib/validation';

export default function RegisterPage() {
  const { t, i18n } = useTranslation();
  const [createdFor, setCreatedFor] = useState<string | null>(null);
  const schema = useMemo(() => {
    const f = fields(t);
    return z.object({
      firstName: f.name,
      lastName: f.name,
      email: f.email,
      phoneNo: f.phone,
      password: f.password,
      gdprConsent: f.gdpr,
    });
  }, [t]);

  const { form, submit, serverError, submitting } = useApiForm({
    schema,
    onSubmit: async (values) => {
      await api('/auth/register', {
        method: 'POST',
        auth: false,
        body: { ...values, preferredLanguage: i18n.language.slice(0, 2) === 'en' ? 'en' : 'ro' },
      });
      setCreatedFor(values.email);
    },
    errorMap: { 409: t('register.exists') },
  });
  const {
    register,
    formState: { errors },
  } = form;

  if (createdFor) {
    return (
      <AuthLayout title={t('register.doneTitle')}>
        <StatusMessage
          tone="success"
          title={t('register.doneTitle')}
          text={t('register.doneText', { email: createdFor })}
        >
          <Link to="/login" className="inline-block font-medium text-spruce underline underline-offset-4">
            {t('register.login')}
          </Link>
        </StatusMessage>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t('register.title')} subtitle={t('register.subtitle')}>
      <form onSubmit={submit} noValidate className="space-y-5">
        {serverError && <Alert tone="error">{serverError}</Alert>}
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t('common.firstName')} error={errors.firstName?.message}>
            {(id, d) => (
              <Input
                id={id}
                autoComplete="given-name"
                invalid={!!errors.firstName}
                aria-describedby={d}
                {...register('firstName')}
              />
            )}
          </Field>
          <Field label={t('common.lastName')} error={errors.lastName?.message}>
            {(id, d) => (
              <Input
                id={id}
                autoComplete="family-name"
                invalid={!!errors.lastName}
                aria-describedby={d}
                {...register('lastName')}
              />
            )}
          </Field>
        </div>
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
        <Field label={t('common.phone')} error={errors.phoneNo?.message}>
          {(id, d) => (
            <Input
              id={id}
              type="tel"
              autoComplete="tel"
              invalid={!!errors.phoneNo}
              aria-describedby={d}
              {...register('phoneNo')}
            />
          )}
        </Field>
        <Field
          label={t('common.password')}
          error={errors.password?.message}
          hint={t('validation.passwordMin')}
        >
          {(id, d) => (
            <PasswordInput
              id={id}
              autoComplete="new-password"
              invalid={!!errors.password}
              aria-describedby={d}
              {...register('password')}
            />
          )}
        </Field>
        <Checkbox
          label={t('register.gdpr')}
          error={errors.gdprConsent?.message}
          {...register('gdprConsent')}
        />
        <Button type="submit" className="w-full" loading={submitting}>
          {t('register.submit')}
        </Button>
      </form>
      <p className="mt-6 text-sm text-ink-soft">
        {t('register.haveAccount')}{' '}
        <Link to="/login" className="font-medium text-spruce underline underline-offset-4">
          {t('register.login')}
        </Link>
      </p>
    </AuthLayout>
  );
}
