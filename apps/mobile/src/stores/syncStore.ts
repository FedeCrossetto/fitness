import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Preferencias de sincronización de entrenamientos con servicios externos. */
interface SyncState {
  /** Escribir entrenamientos completados en Apple Health (solo iOS). */
  appleHealth: boolean;
  setAppleHealth: (v: boolean) => void;
}

export const useSyncStore = create<SyncState>()(
  persist(
    (set) => ({
      appleHealth: false,
      setAppleHealth: (v) => set({ appleHealth: v }),
    }),
    {
      name: 'reset-fitness-sync',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
