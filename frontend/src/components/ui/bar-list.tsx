/** Horizontal bars for a short ranking (per doctor, per service, per day). Pure CSS, no chart library. */
export function BarList({ items }: { items: { label: string; value: number; display?: string }[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-2.5">
      {items.map((item) => (
        <li key={item.label} className="text-sm">
          <div className="mb-1 flex justify-between gap-3">
            <span className="truncate">{item.label}</span>
            <span className="font-medium tabular-nums">{item.display ?? item.value}</span>
          </div>
          <div className="h-2 rounded-full bg-mist" aria-hidden>
            <div className="h-2 rounded-full bg-spruce" style={{ width: `${(item.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function StatTile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-panel border border-line bg-paper p-4">
      <div className="text-sm text-ink-soft">{label}</div>
      <div className="mt-1 font-display text-2xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}
