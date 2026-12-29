import { openPlans } from '../navigation/navigationRef';
import { useAccessStore } from '../stores/accessStore';
import { useTrainingStore } from '../stores/trainingStore';
import type { PlansReason } from '../types/navigation';

/** Rutinas propias de la versión gratis. El servidor corta en el mismo número. */
export const FREE_ROUTINES = 3;
/** Hasta dónde llegan los gráficos de la versión gratis. */
export const FREE_CHART_DAYS = 30;

/** Algo que la versión gratis no incluye: muestra los planes y devuelve true para que quien llama no siga. */
export function needsPro(reason: Exclude<PlansReason, 'chat'>): boolean {
  if (useAccessStore.getState().tier !== 'free') return false;
  openPlans({ view: 'pro', reason });
  return true;
}

/** Antes de crear, duplicar o guardar una rutina. */
export function canAddRoutine(): boolean {
  return (useTrainingStore.getState().routines?.length ?? 0) < FREE_ROUTINES || !needsPro('routines');
}
