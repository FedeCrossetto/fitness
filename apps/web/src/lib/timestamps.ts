/** Compara timestamps ISO de Postgres/JS sin errores de formato string. */
export function isAfterTimestamp(value: string, since: string): boolean {
  return new Date(value).getTime() > new Date(since).getTime();
}

/** Día en hora local, "2026-12-29". `toISOString` da el de Londres: a la noche ya es el siguiente. */
export function isoDay(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
