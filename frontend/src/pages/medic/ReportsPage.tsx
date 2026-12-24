import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BarList, StatTile } from '@/components/ui/bar-list';
import { Field, Input } from '@/components/ui/field';
import { PageHeader, Panel } from '@/components/ui/page-header';
import { QueryState } from '@/components/ui/query-state';
import { Tabs } from '@/components/ui/tabs';
import { daysFromToday, formatDate, formatMoney, today } from '@/lib/format';
import { useApiQuery } from '@/lib/queries';

type Tab = 'appointments' | 'financial' | 'treatments' | 'patients' | 'stock';
type Range = { from: string; to: string };

type AppointmentsReport = {
  total: number;
  byStatus: Record<string, number>;
  cancellationRate: number;
  byDoctor: { doctorId: number; name: string; count: number }[];
  byDay: { date: string; count: number }[];
};
type FinancialReport = {
  collected: string;
  refunded: string;
  billedForPeriodTreatments: string;
  outstandingForPeriodTreatments: string;
  byMethod: Record<string, string>;
  byDay: { date: string; amount: string }[];
};
type TreatmentsReport = {
  topServices: { serviceId: number; name: string; quantity: number; revenue: string }[];
  treatmentsPerDoctor: { doctorId: number; name: string; count: number }[];
};
type PatientsReport = { totalPatients: number; newPatients: number; activePatients: number };
type StockReport = {
  totalItems: number;
  byCategory: Record<string, number>;
  lowStock: { id: number; name: string; quantity: number; minimumQuantity: number; unit: string }[];
  openOrders: number;
};

const Tiles = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>;

function AppointmentsView({ range }: { range: Range }) {
  const { t } = useTranslation();
  const query = useApiQuery<AppointmentsReport>('/reports/appointments', range);
  return (
    <QueryState query={query}>
      {(r) => (
        <div className="space-y-6">
          <Tiles>
            <StatTile label={t('reports.total')} value={r.total} />
            <StatTile label={t('reports.cancellationRate')} value={`${r.cancellationRate}%`} />
            {Object.entries(r.byStatus).map(([s, n]) => <StatTile key={s} label={t(`status.${s}`)} value={n} />)}
          </Tiles>
          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title={t('reports.perDoctor')}>
              {r.byDoctor.length ? <BarList items={r.byDoctor.map((d) => ({ label: d.name, value: d.count }))} /> : <p className="text-ink-soft">{t('common.noResults')}</p>}
            </Panel>
            <Panel title={t('reports.perDay')}>
              {r.byDay.length ? <BarList items={r.byDay.map((d) => ({ label: formatDate(d.date), value: d.count }))} /> : <p className="text-ink-soft">{t('common.noResults')}</p>}
            </Panel>
          </div>
        </div>
      )}
    </QueryState>
  );
}

function FinancialView({ range }: { range: Range }) {
  const { t } = useTranslation();
  const query = useApiQuery<FinancialReport>('/reports/financial', range);
  return (
    <QueryState query={query}>
      {(r) => (
        <div className="space-y-6">
          <Tiles>
            <StatTile label={t('reports.collected')} value={formatMoney(r.collected)} />
            <StatTile label={t('reports.refunded')} value={formatMoney(r.refunded)} />
            <StatTile label={t('reports.billed')} value={formatMoney(r.billedForPeriodTreatments)} />
            <StatTile label={t('reports.outstanding')} value={formatMoney(r.outstandingForPeriodTreatments)} />
          </Tiles>
          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title={t('reports.byMethod')}>
              <BarList items={Object.entries(r.byMethod).map(([m, v]) => ({ label: t(`method.${m}`), value: Number(v), display: formatMoney(v) }))} />
            </Panel>
            <Panel title={t('reports.perDay')}>
              {r.byDay.length ? <BarList items={r.byDay.map((d) => ({ label: formatDate(d.date), value: Number(d.amount), display: formatMoney(d.amount) }))} /> : <p className="text-ink-soft">{t('common.noResults')}</p>}
            </Panel>
          </div>
        </div>
      )}
    </QueryState>
  );
}

function TreatmentsView({ range }: { range: Range }) {
  const { t } = useTranslation();
  const query = useApiQuery<TreatmentsReport>('/reports/treatments', range);
  return (
    <QueryState query={query}>
      {(r) => (
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title={t('reports.topServices')}>
            {r.topServices.length ? <BarList items={r.topServices.map((s) => ({ label: s.name, value: s.quantity, display: `${s.quantity} (${formatMoney(s.revenue)})` }))} /> : <p className="text-ink-soft">{t('common.noResults')}</p>}
          </Panel>
          <Panel title={t('reports.perDoctor')}>
            {r.treatmentsPerDoctor.length ? <BarList items={r.treatmentsPerDoctor.map((d) => ({ label: d.name, value: d.count }))} /> : <p className="text-ink-soft">{t('common.noResults')}</p>}
          </Panel>
        </div>
      )}
    </QueryState>
  );
}

function PatientsView({ range }: { range: Range }) {
  const { t } = useTranslation();
  const query = useApiQuery<PatientsReport>('/reports/patients', range);
  return (
    <QueryState query={query}>
      {(r) => (
        <Tiles>
          <StatTile label={t('reports.totalPatients')} value={r.totalPatients} />
          <StatTile label={t('reports.newPatients')} value={r.newPatients} />
          <StatTile label={t('reports.activePatients')} value={r.activePatients} />
        </Tiles>
      )}
    </QueryState>
  );
}

/** Stock is a snapshot of now, so the date range does not apply to it. */
function StockView() {
  const { t } = useTranslation();
  const query = useApiQuery<StockReport>('/reports/stock');
  return (
    <QueryState query={query}>
      {(r) => (
        <div className="space-y-6">
          <Tiles>
            <StatTile label={t('reports.totalItems')} value={r.totalItems} />
            <StatTile label={t('reports.openOrders')} value={r.openOrders} />
            <StatTile label={t('stock.low')} value={r.lowStock.length} />
          </Tiles>
          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title={t('reports.byCategory')}>
              <BarList items={Object.entries(r.byCategory).map(([c, n]) => ({ label: t(`category.${c}`), value: n }))} />
            </Panel>
            <Panel title={t('reports.lowStock')}>
              {r.lowStock.length ? (
                <ul className="divide-y divide-line text-sm">
                  {r.lowStock.map((i) => (
                    <li key={i.id} className="flex justify-between gap-3 py-2">
                      <span>{i.name}</span>
                      <span className="tabular-nums text-signal">{i.quantity} / {i.minimumQuantity} {i.unit}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-ink-soft">{t('reports.stockOk')}</p>
              )}
            </Panel>
          </div>
        </div>
      )}
    </QueryState>
  );
}

export default function ReportsPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('appointments');
  const [range, setRange] = useState<Range>({ from: daysFromToday(-30), to: today() });

  return (
    <div className="space-y-6">
      <PageHeader title={t('reports.title')} />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={(['appointments', 'financial', 'treatments', 'patients', 'stock'] as const).map((id) => ({ id, label: t(`reports.tab.${id}`) }))}
      />
      {tab !== 'stock' && (
        <div className="grid max-w-md gap-3 sm:grid-cols-2">
          <Field label={t('common.from')}>{(id) => <Input id={id} type="date" max={range.to} value={range.from} onChange={(e) => e.target.value && setRange({ ...range, from: e.target.value })} />}</Field>
          <Field label={t('common.to')}>{(id) => <Input id={id} type="date" min={range.from} value={range.to} onChange={(e) => e.target.value && setRange({ ...range, to: e.target.value })} />}</Field>
        </div>
      )}
      {tab === 'appointments' && <AppointmentsView range={range} />}
      {tab === 'financial' && <FinancialView range={range} />}
      {tab === 'treatments' && <TreatmentsView range={range} />}
      {tab === 'patients' && <PatientsView range={range} />}
      {tab === 'stock' && <StockView />}
    </div>
  );
}
