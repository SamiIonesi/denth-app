import { cn } from '@/lib/utils';

type Props<K extends string> = { tabs: { id: K; label: string }[]; value: K; onChange: (id: K) => void };

export function Tabs<K extends string>({ tabs, value, onChange }: Props<K>) {
  return (
    <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          type="button"
          aria-selected={tab.id === value}
          onClick={() => onChange(tab.id)}
          className={cn(
            '-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors',
            tab.id === value ? 'border-spruce text-spruce' : 'border-transparent text-ink-soft hover:text-ink',
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
