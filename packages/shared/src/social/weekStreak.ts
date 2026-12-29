/** Número de semana (lunes a domingo) de una fecha YYYY-MM-DD: las consecutivas difieren en 1. */
export function weekIndex(iso: string): number {
  return Math.floor((Date.parse(`${iso}T00:00:00Z`) / 86_400_000 + 3) / 7);
}

/** Semanas seguidas con al menos un entrenamiento. La actual suma si ya entrenó, y si no todavía no corta la racha. */
export function weekStreak(dates: string[], today: string): number {
  const weeks = new Set(dates.map(weekIndex));
  let week = weekIndex(today);
  let count = weeks.has(week) ? 1 : 0;
  while (weeks.has(--week)) count += 1;
  return count;
}
