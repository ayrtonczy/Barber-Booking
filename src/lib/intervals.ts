// Half-open minute ranges [start, end) within a day.
export type Interval = { start: number; end: number };

/** Sorts and merges overlapping or touching intervals. */
export function mergeIntervals(list: Interval[]): Interval[] {
  const sorted = [...list].filter((i) => i.end > i.start).sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const i of sorted) {
    const last = out.at(-1);
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else out.push({ ...i });
  }
  return out;
}

/** Removes `cut` from every interval, splitting where needed. */
export function subtractInterval(list: Interval[], cut: Interval): Interval[] {
  return mergeIntervals(
    list.flatMap((i) => {
      if (cut.end <= i.start || cut.start >= i.end) return [i];
      const pieces: Interval[] = [];
      if (cut.start > i.start) pieces.push({ start: i.start, end: cut.start });
      if (cut.end < i.end) pieces.push({ start: cut.end, end: i.end });
      return pieces;
    }),
  );
}

/** Overlap of two interval lists. */
export function intersectIntervals(a: Interval[], b: Interval[]): Interval[] {
  const out: Interval[] = [];
  for (const x of a) {
    for (const y of b) {
      const start = Math.max(x.start, y.start);
      const end = Math.min(x.end, y.end);
      if (end > start) out.push({ start, end });
    }
  }
  return mergeIntervals(out);
}

/** Gaps between consecutive intervals (e.g. a weekly lunch break). */
export function gapsBetween(list: Interval[]): Interval[] {
  const merged = mergeIntervals(list);
  return merged.slice(1).map((i, idx) => ({ start: merged[idx].end, end: i.start }));
}
