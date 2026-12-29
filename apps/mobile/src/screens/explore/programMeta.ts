import { useTranslation } from '../../stores/i18nStore';
import type { ExploreProgram } from '../../types/database';

/** "8 semanas · 3 entrenamientos · Intermedio" */
export function useProgramMeta(): (program: ExploreProgram) => string {
  const { t, i18n } = useTranslation();
  const count = (n: number, one: string, many: string) => (n === 1 ? one : i18n(many, { n }));
  return (program) => [
    program.weeks ? count(program.weeks, t.explore.week_one, t.explore.week_many) : null,
    count(program.days, t.explore.day_one, t.explore.day_many),
    program.level ? t.explore.level[program.level] : null,
  ].filter(Boolean).join(' · ');
}
