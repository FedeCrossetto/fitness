/** Rutinas por tiempo: ejercicios y descansos sueltos, y circuitos que se repiten por vueltas. */
export interface IntervalItemLike {
  sort_order: number;
  kind: string;
  duration_seconds: number | null;
  circuit_group: string | null;
  circuit_rounds: number | null;
}

export const DEFAULT_INTERVAL_SECONDS = 30;

export interface IntervalBlock<T> {
  /** Vueltas del circuito; null si son ejercicios sueltos, uno atrás del otro. */
  rounds: number | null;
  items: T[];
  /** Lo que dura el bloque entero, con todas sus vueltas. */
  seconds: number;
}

/** Agrupa la rutina como se lee: "3 vueltas de esto", "después esto otro". */
export function intervalBlocks<T extends IntervalItemLike>(items: readonly T[]): IntervalBlock<T>[] {
  const sorted = [...items].sort((a, b) => a.sort_order - b.sort_order);
  const blocks: IntervalBlock<T>[] = [];
  for (let i = 0; i < sorted.length;) {
    const group = sorted[i]!.circuit_group;
    let end = i + 1;
    if (group) while (end < sorted.length && sorted[end]!.circuit_group === group) end++;
    // Un circuito de un solo ejercicio es un ejercicio suelto.
    const run = sorted.slice(i, end);
    const rounds = run.length > 1 ? Math.max(1, run[0]!.circuit_rounds ?? 1) : null;
    const seconds = run.reduce((sum, item) => sum + (item.duration_seconds ?? DEFAULT_INTERVAL_SECONDS), 0) * (rounds ?? 1);
    const last = blocks[blocks.length - 1];
    if (rounds === null && last?.rounds === null) {
      last.items.push(...run);
      last.seconds += seconds;
    } else {
      blocks.push({ rounds, items: run, seconds });
    }
    i = end;
  }
  return blocks;
}

export const intervalSeconds = (items: readonly IntervalItemLike[]): number =>
  intervalBlocks(items).reduce((sum, block) => sum + block.seconds, 0);
