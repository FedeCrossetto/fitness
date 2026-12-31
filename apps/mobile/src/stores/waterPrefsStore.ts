import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { trackWaterDrinks, type WaterDrink } from '@reset-fitness/shared';

interface WaterPrefs {
  enabled: boolean;
  /** Horario de los avisos, en minutos desde la medianoche. */
  from: number;
  to: number;
  /** Meta elegida en este teléfono: vale cuando el día no trae una. */
  goalMl: number | null;
  /** Cargas del día `date`, con su hora. */
  date: string | null;
  drinks: WaterDrink[];
  set: (patch: Partial<Pick<WaterPrefs, 'enabled' | 'from' | 'to' | 'goalMl'>>) => void;
  /** Anota el total del día: si subió, esa es la última carga. */
  track: (date: string, totalMl: number, at: number) => void;
  reset: () => void;
}

export const useWaterPrefs = create<WaterPrefs>()(
  persist(
    (set) => ({
      enabled: false,
      from: 8 * 60,
      to: 22 * 60,
      goalMl: null,
      date: null,
      drinks: [],
      set: (patch) => set(patch),
      track: (date, totalMl, at) => set((state) => {
        const before = state.date === date ? state.drinks : [];
        const drinks = trackWaterDrinks(before, totalMl, at);
        return state.date === date && drinks === before ? state : { date, drinks };
      }),
      reset: () => set({ goalMl: null, date: null, drinks: [] }),
    }),
    { name: 'reset-fitness-water', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
