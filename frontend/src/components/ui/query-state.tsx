import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { apiErrorMessage } from '@/lib/errors';
import { Alert } from './alert';
import { Button } from './button';
import { Spinner } from './spinner';

/** Loading, error (with retry) and data states of any query, so pages only describe the data case. */
export function QueryState<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  const { t } = useTranslation();
  if (query.isPending) return <Spinner label={t('common.loading')} />;
  if (query.isError) {
    return (
      <div className="space-y-3">
        <Alert tone="error">{apiErrorMessage(query.error, t)}</Alert>
        <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
          {t('common.retry')}
        </Button>
      </div>
    );
  }
  return <>{children(query.data)}</>;
}
