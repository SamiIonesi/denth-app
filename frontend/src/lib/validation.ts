import type { TFunction } from 'i18next';
import { z } from 'zod';

/** Reusable field rules, so every form validates (and words its errors) the same way. */
export function fields(t: TFunction) {
  const required = t('validation.required');
  return {
    email: z
      .string()
      .trim()
      .min(1, required)
      .pipe(z.email(t('validation.email'))),
    // Same minimum as the backend DTOs (MinLength 8).
    password: z.string().min(8, t('validation.passwordMin')),
    currentPassword: z.string().min(1, required),
    name: z.string().trim().min(1, required).max(100),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9 ()-]{6,20}$/, t('validation.phone')),
    gdpr: z.literal(true, t('validation.gdpr')),
  };
}

/** Adds the "repeat password" rule to an object schema that has `password` and `confirmPassword`. */
export function passwordsMatch<T extends z.ZodType<{ confirmPassword: string } & Record<string, unknown>>>(
  schema: T,
  field: string,
  t: TFunction,
) {
  return schema.refine((v) => v[field] === v.confirmPassword, {
    message: t('validation.passwordMatch'),
    path: ['confirmPassword'],
  });
}
