/*
  Brand motif: a working week as a grid of 30 minute slots, the unit the whole app is built on.
  Filled blocks are booked, brass outlines are free. The pattern is fixed (no randomness) so the
  page does not change between renders.
*/
const DAYS = 5;
const SLOTS = 14;

// "taken" slots per day column, by slot index
const TAKEN: number[][] = [
  [0, 1, 2, 4, 5, 8, 9, 11],
  [1, 2, 3, 6, 7, 10],
  [0, 3, 4, 5, 6, 9, 12, 13],
  [2, 3, 7, 8, 9, 10],
  [0, 1, 5, 6, 11, 12],
];
const FREE: Record<string, true> = { '0-3': true, '1-4': true, '2-1': true, '3-5': true, '4-8': true };

export function SlotStrip({ className }: { className?: string }) {
  return (
    <div className={className} aria-hidden>
      <div className="grid grid-cols-5 gap-2">
        {Array.from({ length: DAYS }, (_, d) => (
          <div key={d} className="flex flex-col gap-2">
            {Array.from({ length: SLOTS }, (_, s) => {
              const taken = TAKEN[d].includes(s);
              const free = FREE[`${d}-${s}`];
              return (
                <div
                  key={s}
                  className={
                    free
                      ? 'h-7 rounded-md border-2 border-brass'
                      : taken
                        ? 'h-7 rounded-md bg-enamel/20'
                        : 'h-7 rounded-md border border-enamel/15'
                  }
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
