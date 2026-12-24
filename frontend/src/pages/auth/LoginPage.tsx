import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '@/auth/useAuth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, Input, PasswordInput } from '@/components/ui/field';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { useApiForm } from '@/lib/useApiForm';
import { fields } from '@/lib/validation';

export default function LoginPage() {
  const { t } = useTranslation();
  const { login } = useAuth();
  const schema = useMemo(() => {
    const f = fields(t);
    return z.object({ email: f.email, password: f.currentPassword });
  }, [t]);

  // After a successful login <GuestOnly> redirects to the page the user wanted.
  const { form, submit, serverError, submitting } = useApiForm({
    schema,
    defaultValues: { email: '', password: '' },
    onSubmit: async ({ email, password }) => {
      await login(email, password);
    },
    errorMap: { 401: t('login.invalid'), 403: t('login.unverified') },
  });
  const {
    register,
    formState: { errors },
  } = form;

  return (
    <AuthLayout title={t('login.title')} subtitle={t('login.subtitle')}>
      <form onSubmit={submit} noValidate className="space-y-5">
        {serverError && <Alert tone="error">{serverError}</Alert>}
        <Field label={t('common.email')} error={errors.email?.message}>
          {(id, describedBy) => (
            <Input
              id={id}
              type="email"
              autoComplete="email"
              invalid={!!errors.email}
              aria-describedby={describedBy}
              {...register('email')}
            />
          )}
        </Field>
        <Field label={t('common.password')} error={errors.password?.message}>
          {(id, describedBy) => (
            <PasswordInput
              id={id}
              autoComplete="current-password"
              invalid={!!errors.password}
              aria-describedby={describedBy}
              {...register('password')}
            />
          )}
        </Field>
        <Button type="submit" className="w-full" loading={submitting}>
          {t('login.submit')}
        </Button>
      </form>
      <div className="mt-6 space-y-2 text-sm text-ink-soft">
        <p>
          <Link to="/forgot-password" className="font-medium text-spruce underline underline-offset-4">
            {t('login.forgot')}
          </Link>
        </p>
        <p>
          {t('login.noAccount')}{' '}
          <Link to="/register" className="font-medium text-spruce underline underline-offset-4">
            {t('login.register')}
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
