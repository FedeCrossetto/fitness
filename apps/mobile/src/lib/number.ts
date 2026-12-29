import { i as fill } from '@reset-fitness/shared';
import { currentTexts, useI18nStore } from '../stores/i18nStore';

export const numberLocale = (): string => (useI18nStore.getState().language === 'en' ? 'en-US' : 'es-AR');

/** Número con coma decimal (punto en inglés) y sin ceros de más: 62.5 → "62,5", 60 → "60". */
export const decimal = (value: number, digits = 1): string => value.toLocaleString(numberLocale(), { maximumFractionDigits: digits });

/** Lo mismo para un campo que se edita: con todos sus decimales y sin separador de miles. */
export const decimalText = (value: number | string): string => (numberLocale() === 'en-US' ? String(value) : String(value).replace('.', ','));

export const kilos = (value: number | null | undefined, digits = 0): string => `${decimal(value ?? 0, digits)} kg`;

/** "1 serie", "3 series". */
export const setCount = (n: number): string => (n === 1 ? currentTexts().social.one_set : fill(currentTexts().social.n_sets, { n }));
