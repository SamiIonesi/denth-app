import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import type { Role } from '@/auth/types';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input, PasswordInput, Select } from '@/components/ui/field';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { StatusMessage } from '@/components/layout/StatusMessage';
import { FullPageSpinner } from '@/components/ui/spinner';
import { api } from '@/lib/api';
import { useApiForm } from '@/lib/useApiForm';
import { fields } from '@/lib/validation';

type Invitation = {
  email: string;
  role: Exclude<Role, 'PATIENT'>;
  clinic: { id: number; name: string } | null;
};
type Specialization = { id: number; name: string };

export default function AcceptInvitationPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const token = useSearchParams()[0].get('token') ?? '';

  const invitation = useQuery({
    queryKey: ['invitation', token],
    queryFn: () =>
      api<Invitation>(`/invitations/validate?token=${encodeURIComponent(token)}`, { auth: false }),
    enabled: !!token,
    retry: false,
  });
  const isDoctor = invitation.data?.role === 'DOCTOR';
  const specializations = useQuery({
    queryKey: ['specializations'],
    queryFn: () => api<Specialization[]>('/specializations', { auth: false }),
    enabled: isDoctor,
  });

  const schema = useMemo(() => {
    const f = fields(t);
    return z.object({
      firstName: f.name,
      lastName: f.name,
      phoneNo: f.phone,
      password: f.password,
      // Only doctors pick one; for the others the field stays empty.
      specializationId: isDoctor ? z.string().min(1, t('validation.specialization')) : z.string(),
      gdprConsent: f.gdpr,
    });
  }, [t, isDoctor]);

  const { form, submit, serverError, submitting } = useApiForm({
    schema,
    defaultValues: { specializationId: '' },
    onSubmit: async ({ specializationId, ...rest }) => {
      await api('/invitations/accept', {
        method: 'POST',
        auth: false,
        body: {
          token,
          ...rest,
          ...(isDoctor ? { specializationId: Number(specializationId) } : {}),
          preferredLanguage: i18n.language.slice(0, 2) === 'en' ? 'en' : 'ro',
        },
      });
      toast.success(t('invitation.done'));
      navigate('/login', { replace: true });
    },
  });
  const {
    register,
    formState: { errors },
  } = form;

  if (invitation.isPending && token) return <FullPageSpinner label={t('common.loading')} />;
  if (!token || invitation.isError || !invitation.data) {
    return (
      <AuthLayout title={t('invitation.invalidTitle')}>
        <StatusMessage tone="error" title={t('invitation.invalidTitle')} text={t('invitation.invalidText')}>
          <Link to="/login" className="inline-block font-medium text-spruce underline underline-offset-4">
            {t('common.backToLogin')}
          </Link>
        </StatusMessage>
      </AuthLayout>
    );
  }

  const { email, role, clinic } = invitation.data;
  const roleLabel = t(`roles.${role}`).toLowerCase();
  const subtitle = clinic
    ? t('invitation.subtitle', { clinic: clinic.name, role: roleLabel })
    : t('invitation.subtitleNoClinic', { role: roleLabel });

  return (
    <AuthLayout title={t('invitation.title')} subtitle={subtitle}>
      <form onSubmit={submit} noValidate className="space-y-5">
        {serverError && <Alert tone="error">{serverError}</Alert>}
        <Field label={t('common.email')}>{(id) => <Input id={id} value={email} readOnly disabled />}</Field>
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
        {isDoctor && (
          <Field label={t('invitation.specialization')} error={errors.specializationId?.message}>
            {(id, d) => (
              <Select
                id={id}
                invalid={!!errors.specializationId}
                aria-describedby={d}
                {...register('specializationId')}
              >
                <option value="">{t('invitation.chooseSpecialization')}</option>
                {specializations.data?.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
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
          {t('invitation.submit')}
        </Button>
      </form>
    </AuthLayout>
  );
}
