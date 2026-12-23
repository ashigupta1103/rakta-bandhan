import { GROUPS, canGive } from './blood.ts';

/** Every possible gift, as a thread from donor column i to patient column j. */
export const THREADS = GROUPS.flatMap((d, i) => GROUPS.flatMap((r, j) => (canGive(d, r) ? [{ i, j }] : [])));

/**
 * One thread in an 800 x 100 box. pull is its tension: 0 hangs loose,
 * 1 is tight and straight, below 0 is slacker still.
 */
export function threadPath(i: number, j: number, pull = 0): string {
  const a = 50 + 100 * i;
  const b = 50 + 100 * j;
  const sway = i === j ? 16 : 0;
  const mix = (loose: number, tight: number) => +(loose + (tight - loose) * pull).toFixed(1);
  const step = (b - a) / 3;
  return `M${a} 0C${mix(a + sway, a + step)} ${mix(62, 33)} ${mix(b - sway, a + 2 * step)} ${mix(38, 67)} ${b} 100`;
}

export const DROP = 'M20 1C26 13 37 21 37 32A17 15 0 0 1 3 32C3 21 14 13 20 1Z';
