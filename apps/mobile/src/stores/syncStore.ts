import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Preferencias de sincronización de entrenamientos con servicios externos. */
interface SyncState {
  /** Escribir entrenamientos completados en Apple Health (solo iOS). */
  appleHealth: boolean;
  /** Strava: reservado — todavía sin OAuth, el switch queda deshabilitado. */
  strava: boolean;
  setAppleHealth: (v: boolean) => void;
  setStrava: (v: boolean) => void;
}

export const useSyncStore = create<SyncState>()(
  persist(
    (set) => ({
      appleHealth: false,
      strava: false,
      setAppleHealth: (v) => set({ appleHealth: v }),
      setStrava: (v) => set({ strava: v }),
    }),
    {
      name: 'reset-fitness-sync',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
