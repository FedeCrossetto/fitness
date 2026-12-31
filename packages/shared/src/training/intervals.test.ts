import { describe, expect, it } from 'vitest';
import { intervalBlocks, intervalSeconds } from './intervals';
import { phaseIndexOn, phaseStarts } from './phases';

const item = (sort_order: number, duration_seconds: number | null, circuit_group: string | null = null, circuit_rounds: number | null = null) =>
  ({ sort_order, duration_seconds, circuit_group, circuit_rounds, kind: 'exercise' });

describe('intervalBlocks', () => {
  it('junta los sueltos y separa cada circuito con sus vueltas', () => {
    const blocks = intervalBlocks([item(3, 40, 'a', 3), item(1, 60), item(2, 30), item(4, 20, 'a', 3), item(5, 10, 'b', 2), item(6, 10, 'b', 2), item(7, null)]);
    expect(blocks.map((b) => [b.rounds, b.items.length, b.seconds])).toEqual([[null, 2, 90], [3, 2, 180], [2, 2, 40], [null, 1, 30]]);
  });
  it('un circuito de un solo ejercicio va suelto', () => {
    expect(intervalBlocks([item(1, 60), item(2, 45, 'a', 4)])).toHaveLength(1);
  });
  it('suma el total con las vueltas', () => {
    expect(intervalSeconds([item(1, 60), item(2, 40, 'a', 3), item(3, 20, 'a', 3)])).toBe(240);
    expect(intervalSeconds([])).toBe(0);
  });
});

describe('etapas', () => {
  const starts = phaseStarts([{ duration_weeks: 4 }, { duration_weeks: 2 }, { duration_weeks: null }], '2026-12-07');
  it('encadena las fechas y cruza de año', () => expect(starts).toEqual(['2026-12-07', '2027-01-04', '2027-01-18']));
  it('elige la etapa del día', () => {
    expect(['2026-12-01', '2027-01-03', '2027-01-04', '2027-06-01'].map((day) => phaseIndexOn(starts, day))).toEqual([0, 0, 1, 2]);
  });
  it('sin fecha o sin duración no adivina', () => {
    expect(phaseIndexOn(phaseStarts([{ duration_weeks: 4 }, {}], null), '2026-12-07')).toBeNull();
    expect(phaseIndexOn(phaseStarts([{}, {}], '2026-12-07'), '2026-12-07')).toBeNull();
  });
});
