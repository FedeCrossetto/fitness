import { intervalBlocks, intervalSeconds } from '@reset-fitness/shared';
import type { IntervalItemLike } from '@reset-fitness/shared';

/** "45 min · 4 circuitos · 18 ejercicios" */
export function intervalSummary(items: IntervalItemLike[]): string {
  const circuits = intervalBlocks(items).filter((block) => block.rounds !== null).length;
  const exercises = items.filter((item) => item.kind !== 'rest').length;
  return [
    `${Math.max(1, Math.round(intervalSeconds(items) / 60))} min`,
    circuits ? `${circuits} ${circuits === 1 ? 'circuito' : 'circuitos'}` : '',
    `${exercises} ${exercises === 1 ? 'ejercicio' : 'ejercicios'}`,
  ].filter(Boolean).join(' · ');
}
