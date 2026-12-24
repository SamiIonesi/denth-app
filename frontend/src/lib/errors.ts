import type { TFunction } from 'i18next';
import { ApiError } from './api';

/** Per-screen overrides: HTTP status -> translated message. */
export type ErrorMap = Partial<Record<number, string>>;

/**
 * The one place that turns a failed request into text for the user.
 * Backend messages are English and technical, so they are never shown directly.
 */
export function apiErrorMessage(error: unknown, t: TFunction, overrides: ErrorMap = {}): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return t('common.networkError');
    if (overrides[error.status]) return overrides[error.status] as string;
    if (error.status === 429) return t('login.tooMany');
  }
  return t('common.unexpectedError');
}
