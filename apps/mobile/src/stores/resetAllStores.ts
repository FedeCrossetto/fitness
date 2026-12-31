import { useAccessStore } from './accessStore';
import { useTrainingStore } from './trainingStore';
import { useProgressStore } from './progressStore';
import { useInboxStore } from './inboxStore';
import { useSocialStore } from './socialStore';
import { useStravaStore } from './stravaStore';
import { useWaterPrefs } from './waterPrefsStore';
import { useNutritionStore } from './nutritionStore';

/**
 * Limpia todos los stores de datos de usuario.
 * Llamar al cerrar sesión antes de limpiar authStore.
 */
export function resetAllStores(): void {
  useAccessStore.getState().reset();
  useTrainingStore.getState().reset();
  useProgressStore.getState().reset();
  useInboxStore.getState().reset();
  useStravaStore.getState().reset();
  useSocialStore.getState().reset();
  useWaterPrefs.getState().reset();
  // nutritionStore no tiene reset propio; limpiamos directamente.
  useNutritionStore.setState({ meals: [], plan: [], myFoods: [], trainerFoods: [], mySubmissions: [], loading: false, error: null });
}
