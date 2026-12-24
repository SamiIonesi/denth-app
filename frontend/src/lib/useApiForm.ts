import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, type DefaultValues, type FieldValues } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { apiErrorMessage, type ErrorMap } from './errors';

type Options<T extends FieldValues> = {
  schema: z.ZodType<T, T>;
  defaultValues?: DefaultValues<T>;
  /** Runs after validation. Throw (or let an ApiError escape) to show an error under the form. */
  onSubmit: (values: T) => Promise<void>;
  errorMap?: ErrorMap;
};

/**
 * Every form in the app: validation with zod, a loading state, and one place for server errors.
 * Pages only describe their fields and what happens on success.
 */
export function useApiForm<T extends FieldValues>({ schema, defaultValues, onSubmit, errorMap }: Options<T>) {
  const { t } = useTranslation();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<T>({ resolver: zodResolver(schema), defaultValues });

  const submit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      await onSubmit(values);
    } catch (error) {
      setServerError(apiErrorMessage(error, t, errorMap));
    }
  });

  return { form, submit, serverError, submitting: form.formState.isSubmitting };
}
