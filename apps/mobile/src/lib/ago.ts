import { i, type Translations } from '@reset-fitness/shared';
import { formatShortDate, toISODate } from './dates';

/** "hace 3 h", "ayer", "hace 4 días" o la fecha si pasó más de una semana. */
export function timeAgo(at: string, t: Translations['social']): string {
  const date = new Date(at);
  const minutes = Math.floor((Date.now() - date.getTime()) / 60_000);
  if (minutes < 1) return t.ago_now;
  if (minutes < 60) return i(t.ago_min, { n: minutes });
  const midnight = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const days = Math.round((midnight(new Date()) - midnight(date)) / 86_400_000);
  if (days <= 0) return i(t.ago_h, { n: Math.floor(minutes / 60) });
  if (days === 1) return t.yesterday;
  if (days < 7) return i(t.ago_d, { n: days });
  const year = date.getFullYear();
  return `${formatShortDate(toISODate(date))}${year === new Date().getFullYear() ? '' : `/${year}`}`;
}
