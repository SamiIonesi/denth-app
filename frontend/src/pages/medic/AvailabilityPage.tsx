import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/useAuth';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Alert } from '@/components/ui/alert';
import { PageHeader, Panel } from '@/components/ui/page-header';
import { QueryState } from '@/components/ui/query-state';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useApiMutation, useApiQuery } from '@/lib/queries';
import { WEEKDAYS, type AvailabilityPeriod, type TimeOff, type Weekday } from '@/types/domain';

type Day = { enabled: boolean; startTime: string; endTime: string };
type Week = Record<Weekday, Day>;

const DEFAULT_DAY: Day = { enabled: false, startTime: '09:00', endTime: '17:00' };
const emptyWeek = (): Week => Object.fromEntries(WEEKDAYS.map((d) => [d, { ...DEFAULT_DAY }])) as Week;

function weekFrom(periods: AvailabilityPeriod[]): Week {
  const week = emptyWeek();
  for (const p of periods) week[p.weekday] = { enabled: true, startTime: p.startTime, endTime: p.endTime };
  return week;
}

function WeekEditor({ doctorId, periods }: { doctorId: number; periods: AvailabilityPeriod[] }) {
  const { t } = useTranslation();
  const [week, setWeek] = useState<Week>(() => weekFrom(periods));

  const save = useApiMutation({
    request: () =>
      api(`/doctors/${doctorId}/availability`, {
        method: 'PUT',
        body: {
          days: WEEKDAYS.filter((d) => week[d].enabled).map((d) => ({
            weekday: d,
            startTime: week[d].startTime,
            endTime: week[d].endTime,
          })),
        },
      }),
    invalidate: [`/doctors/${doctorId}/availability`, `/doctors/${doctorId}/slots`],
    successKey: 'common.saved',
  });

  const update = (day: Weekday, patch: Partial<Day>) => setWeek((w) => ({ ...w, [day]: { ...w[day], ...patch } }));
  const invalid = WEEKDAYS.some((d) => week[d].enabled && week[d].startTime >= week[d].endTime);

  return (
    <div className="space-y-3">
      {WEEKDAYS.map((day) => (
        <div key={day} className="flex flex-wrap items-center gap-3 border-b border-line pb-3 last:border-0">
          <label className="flex w-36 items-center gap-2 font-medium">
            <input
              type="checkbox"
              className="h-5 w-5 accent-spruce"
              checked={week[day].enabled}
              onChange={(e) => update(day, { enabled: e.target.checked })}
            />
            {t(`weekday.${day}`)}
          </label>
          {week[day].enabled ? (
            <div className="flex items-center gap-2">
              <Input type="time" aria-label={t('availability.start')} className="w-32" value={week[day].startTime} onChange={(e) => update(day, { startTime: e.target.value })} />
              <span aria-hidden>-</span>
              <Input type="time" aria-label={t('availability.end')} className="w-32" value={week[day].endTime} onChange={(e) => update(day, { endTime: e.target.value })} />
            </div>
          ) : (
            <span className="text-sm text-ink-soft">{t('availability.off')}</span>
          )}
        </div>
      ))}
      {invalid && <Alert tone="error">{t('availability.invalidRange')}</Alert>}
      <Button disabled={invalid} loading={save.isPending} onClick={() => save.mutate()}>
        {t('common.save')}
      </Button>
    </div>
  );
}

function WeeklyHours({ doctorId }: { doctorId: number }) {
  const { t } = useTranslation();
  const query = useApiQuery<AvailabilityPeriod[]>(`/doctors/${doctorId}/availability`);
  return (
    <Panel title={t('availability.weekly')}>
      {/* The key remounts the editor with the saved hours after every reload of the data. */}
      <QueryState query={query}>
        {(periods) => <WeekEditor key={query.dataUpdatedAt} doctorId={doctorId} periods={periods} />}
      </QueryState>
    </Panel>
  );
}

function TimeOffPanel({ doctorId }: { doctorId: number }) {
  const { t } = useTranslation();
  const query = useApiQuery<TimeOff[]>(`/doctors/${doctorId}/time-off`);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [conflicts, setConflicts] = useState(0);

  const add = useApiMutation({
    request: () =>
      api<{ conflictingAppointments: unknown[] }>(`/doctors/${doctorId}/time-off`, {
        method: 'POST',
        body: { startDate, endDate, ...(reason ? { reason } : {}) },
      }),
    invalidate: [`/doctors/${doctorId}/time-off`, `/doctors/${doctorId}/slots`],
    successKey: 'availability.timeOffAdded',
    onSuccess: (result) => {
      setConflicts(result.conflictingAppointments.length);
      setStartDate('');
      setEndDate('');
      setReason('');
    },
  });
  const remove = useApiMutation({
    request: (id: number) => api(`/time-off/${id}`, { method: 'DELETE' }),
    invalidate: [`/doctors/${doctorId}/time-off`, `/doctors/${doctorId}/slots`],
    successKey: 'availability.timeOffRemoved',
  });

  return (
    <Panel title={t('availability.timeOff')}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t('common.from')}>{(id) => <Input id={id} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />}</Field>
        <Field label={t('common.to')}>{(id) => <Input id={id} type="date" min={startDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} />}</Field>
        <Field label={t('availability.reason')}>{(id) => <Input id={id} value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />}</Field>
      </div>
      <Button className="mt-3" disabled={!startDate || !endDate} loading={add.isPending} onClick={() => add.mutate()}>
        {t('availability.addTimeOff')}
      </Button>
      {conflicts > 0 && (
        <Alert tone="info" className="mt-3">
          {t('availability.conflicts', { count: conflicts })}
        </Alert>
      )}
      <div className="mt-5">
        <QueryState query={query}>
          {(items) =>
            items.length === 0 ? (
              <p className="text-sm text-ink-soft">{t('availability.noTimeOff')}</p>
            ) : (
              <ul className="divide-y divide-line">
                {items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span>
                      {formatDate(item.startDate)} - {formatDate(item.endDate)}
                      {item.reason && <span className="text-ink-soft"> ({item.reason})</span>}
                    </span>
                    <Button variant="ghost" size="sm" aria-label={t('common.delete')} loading={remove.isPending} onClick={() => remove.mutate(item.id)}>
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  </li>
                ))}
              </ul>
            )
          }
        </QueryState>
      </div>
    </Panel>
  );
}

export default function AvailabilityPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const doctorId = user?.doctor?.id;
  if (!doctorId) return null;
  return (
    <div className="space-y-6">
      <PageHeader title={t('availability.title')} />
      <p className="max-w-prose text-ink-soft">{t('availability.intro')}</p>
      <WeeklyHours doctorId={doctorId} />
      <TimeOffPanel doctorId={doctorId} />
    </div>
  );
}
