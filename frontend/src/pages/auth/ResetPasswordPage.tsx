import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, PasswordInput } from '@/components/ui/field';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { api } from '@/lib/api';
import { useApiForm } from '@/lib/useApiForm';
import { fields, passwordsMatch } from '@/lib/validation';

export default function ResetPasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const token = useSearchParams()[0].get('token') ?? '';
  const schema = useMemo(
    () =>
      passwordsMatch(z.object({ password: fields(t).password, confirmPassword: z.string() }), 'password', t),
    [t],
  );

  const { form, submit, serverError, submitting } = useApiForm({
    schema,
    onSubmit: async ({ password }) => {
      await api('/auth/reset-password', {
        method: 'POST',
        auth: false,
        body: { token, newPassword: password },
      });
      toast.success(t('reset.done'));
      navigate('/login', { replace: true });
    },
    errorMap: { 400: t('reset.invalid') },
  });
  const {
    register,
    formState: { errors },
  } = form;

  return (
    <AuthLayout title={t('reset.title')}>
      <form onSubmit={submit} noValidate className="space-y-5">
        {(!token || serverError) && <Alert tone="error">{!token ? t('reset.invalid') : serverError}</Alert>}
        <Field
          label={t('common.newPassword')}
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
        <Field label={t('common.confirmPassword')} error={errors.confirmPassword?.message}>
          {(id, d) => (
            <PasswordInput
              id={id}
              autoComplete="new-password"
              invalid={!!errors.confirmPassword}
              aria-describedby={d}
              {...register('confirmPassword')}
            />
          )}
        </Field>
        <Button type="submit" className="w-full" loading={submitting} disabled={!token}>
          {t('reset.submit')}
        </Button>
      </form>
      <p className="mt-6 text-sm">
        <Link to="/forgot-password" className="font-medium text-spruce underline underline-offset-4">
          {t('reset.requestNew')}
        </Link>
      </p>
    </AuthLayout>
  );
}
