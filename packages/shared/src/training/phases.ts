/** Cuándo empieza cada etapa de un programa con fecha. null si no se puede saber (sin fecha o sin duración). */
export function phaseStarts(phases: readonly { duration_weeks?: number | null }[], programStart: string | null): (string | null)[] {
  let weeks: number | null = programStart ? 0 : null;
  return phases.map((phase) => {
    const start = weeks === null ? null : addWeeks(programStart!, weeks);
    weeks = weeks === null || !phase.duration_weeks ? null : weeks + phase.duration_weeks;
    return start;
  });
}

/** La etapa que toca en una fecha, o null si el programa no las tiene fechadas. Antes de empezar, la primera; al terminar, la última. */
export function phaseIndexOn(starts: readonly (string | null)[], today: string): number | null {
  if (starts.length === 0 || starts.some((start) => start === null)) return null;
  let index = 0;
  starts.forEach((start, i) => { if (start! <= today) index = i; });
  return index;
}

function addWeeks(iso: string, weeks: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year!, month! - 1, day! + weeks * 7)).toISOString().slice(0, 10);
}
