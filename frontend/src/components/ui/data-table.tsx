import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export type Column<T> = { key: string; header: string; cell: (row: T) => ReactNode; align?: 'right' };

type Props<T> = {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  /** Buttons for each row. */
  actions?: (row: T) => ReactNode;
  onRowClick?: (row: T) => void;
};

/**
 * One list component for the whole app: a real table from tablet width up, and a stack of cards
 * on phones (first column is the card title), so nothing needs horizontal scrolling.
 */
export function DataTable<T>({ columns, rows, rowKey, actions, onRowClick }: Props<T>) {
  const { t } = useTranslation();
  const [first, ...rest] = columns;
  const clickable = onRowClick ? 'cursor-pointer hover:bg-spruce-soft/50' : '';

  if (rows.length === 0) {
    return (
      <p className="rounded-panel border border-dashed border-line bg-paper px-4 py-10 text-center text-ink-soft">
        {t('common.noResults')}
      </p>
    );
  }

  return (
    <>
      <div className="hidden overflow-x-auto rounded-panel border border-line bg-paper md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-enamel text-ink-soft">
            <tr>
              {columns.map((c) => (
                <th key={c.key} scope="col" className={`px-4 py-3 font-medium ${c.align === 'right' ? 'text-right' : ''}`}>
                  {c.header}
                </th>
              ))}
              {actions && <th scope="col" className="px-4 py-3 text-right font-medium">{t('common.actions')}</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={rowKey(row)} onClick={() => onRowClick?.(row)} className={clickable}>
                {columns.map((c) => (
                  <td key={c.key} className={`px-4 py-3 align-middle ${c.align === 'right' ? 'text-right' : ''}`}>
                    {c.cell(row)}
                  </td>
                ))}
                {actions && (
                  <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="flex flex-wrap justify-end gap-2">{actions(row)}</div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-3 md:hidden">
        {rows.map((row) => (
          <li
            key={rowKey(row)}
            onClick={() => onRowClick?.(row)}
            className={`rounded-panel border border-line bg-paper p-4 ${clickable}`}
          >
            <div className="font-medium">{first.cell(row)}</div>
            <dl className="mt-2 space-y-1.5 text-sm">
              {rest.map((c) => (
                <div key={c.key} className="flex justify-between gap-4">
                  <dt className="text-ink-soft">{c.header}</dt>
                  <dd className="text-right">{c.cell(row)}</dd>
                </div>
              ))}
            </dl>
            {actions && (
              <div className="mt-3 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
                {actions(row)}
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
