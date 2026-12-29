/** Helpers de fechas en hora local (las columnas `date` de la DB usan fecha local del usuario). */
import { useI18nStore } from '../stores/i18nStore';

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function isTodayDate(iso: string): boolean {
  return iso === todayISO();
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

const NAMES = {
  es: {
    days: ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'],
    short: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'],
    letters: ['D', 'L', 'M', 'M', 'J', 'V', 'S'],
    months: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
  },
  en: {
    days: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    short: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    letters: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  },
};
const names = () => NAMES[useI18nStore.getState().language];

/** Nombre del día con 0=Lunes .. 6=Domingo (convención de la DB). */
export const weekdayName = (index: number): string => names().days[(index + 1) % 7]!;
/** Inicial del día con 0=Lunes .. 6=Domingo. */
export const weekdayLetter = (index: number): string => names().letters[(index + 1) % 7]!;

/** "Lunes 29 de diciembre", con el año cuando no es el actual. */
export function formatLongDate(iso: string): string {
  const day = names().days[new Date(`${iso}T12:00:00`).getDay()];
  return useI18nStore.getState().language === 'en' ? `${day}, ${formatDayMonth(iso)}` : `${day} ${formatDayMonth(iso)}`;
}

/** "Hoy", "Ayer" o la fecha. */
export function dayLabel(iso: string, words: { today: string; yesterday: string }): string {
  if (isTodayDate(iso)) return words.today;
  return iso === addDays(todayISO(), -1) ? words.yesterday : formatLongDate(iso);
}

/** "27/12" ("12/27" en inglés). */
export function formatShortDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  const [day, month] = [d.getDate(), d.getMonth() + 1];
  return useI18nStore.getState().language === 'en' ? `${month}/${day}` : `${day}/${month}`;
}

export function formatTime(isoTimestamp: string): string {
  const d = new Date(isoTimestamp);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatDuration(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = Math.floor(totalSeconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Info de un día para el strip de calendario. */
export function getDayInfo(iso: string): { dayNum: number; dayAbbr: string } {
  const d = new Date(`${iso}T12:00:00`);
  return { dayNum: d.getDate(), dayAbbr: names().short[d.getDay()]! };
}

/** Genera un array de ISO dates de [start..end] días desde hoy. */
export function buildDateRange(before: number, after: number): string[] {
  const result: string[] = [];
  const today = new Date();
  for (let i = -before; i <= after; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    result.push(toISODate(d));
  }
  return result;
}

/** "29 de diciembre", con el año cuando no es el actual. */
export function formatDayMonth(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  const month = names().months[d.getMonth()];
  const thisYear = d.getFullYear() === new Date().getFullYear();
  if (useI18nStore.getState().language === 'en') return `${month} ${d.getDate()}${thisYear ? '' : `, ${d.getFullYear()}`}`;
  return `${d.getDate()} de ${month}${thisYear ? '' : ` de ${d.getFullYear()}`}`;
}
