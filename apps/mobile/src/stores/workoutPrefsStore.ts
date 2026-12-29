import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const REST_OPTIONS = [null, 30, 45, 60, 90, 120, 150, 180, 240, 300] as const;

interface WorkoutPrefs {
  /** Descanso de los ejercicios que agrega el alumno. null = sin descanso. */
  defaultRest: number | null;
  restSound: boolean;
  /** Aviso del teléfono al terminar el descanso, con la app cerrada. */
  restNotification: boolean;
  keepAwake: boolean;
  set: (patch: Partial<Omit<WorkoutPrefs, 'set'>>) => void;
}

export const useWorkoutPrefs = create<WorkoutPrefs>()(
  persist(
    (set) => ({ defaultRest: 90, restSound: true, restNotification: true, keepAwake: true, set: (patch) => set(patch) }),
    { name: 'reset-fitness-workout-prefs', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
