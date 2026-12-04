import type { Quake } from './types';

export interface Metrics {
  count: number;
  mMax: number | null;
  m5: number;
  meanMag: number | null;
  meanDepth: number | null;
  perDay: number;
}

export function metrics(items: Quake[], spanMs: number): Metrics {
  let mMax: number | null = null;
  let m5 = 0;
  let magSum = 0;
  let depthSum = 0;
  for (const q of items) {
    if (mMax === null || q.mag > mMax) mMax = q.mag;
    if (q.mag >= 5) m5++;
    magSum += q.mag;
    depthSum += q.depth;
  }
  const n = items.length;
  return {
    count: n,
    mMax,
    m5,
    meanMag: n ? magSum / n : null,
    meanDepth: n ? depthSum / n : null,
    perDay: n / Math.max(spanMs / 86_400_000, 1e-9),
  };
}
