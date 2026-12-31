import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { staleWhileRevalidate, invalidateCache } from '../lib/cache';
import { deletePrivateImage } from '../services/storage';
import { backfillWeightFromConsultation, isEmptyMeasurement, mergeMeasurementFields } from '../services/measurements';
import { validateBodyMeasurements } from '@reset-fitness/shared';
import { addDays, todayISO } from '../lib/dates';
import type { BodyMeasurementRow, HydrationLogRow, PhotoPosition, ProgressPhotoRow } from '../types/database';

interface ProgressState {
  measurements: BodyMeasurementRow[];
  measurementsLoading: boolean;
  measurementsFailed: boolean;

  photos: ProgressPhotoRow[];
  photosLoading: boolean;
  photosFailed: boolean;

  hydrationToday: HydrationLogRow | null;
  hydrationLoading: boolean;
  /** Registros de hidratación de los últimos 7 días (incluye hoy). */
  hydrationWeek: HydrationLogRow[];

  steps: number;
  setSteps: (steps: number) => void;
  healthConnected: boolean;
  setHealthConnected: (v: boolean) => void;

  loadMeasurements: (userId: string) => Promise<void>;
  /** Guarda en el día (hoy si no se indica) solo lo que se pasa; null borra esa medida. */
  saveMeasurement: (userId: string, data: Partial<BodyMeasurementRow>) => Promise<boolean>;
  loadPhotos: (userId: string) => Promise<void>;
  addPhoto: (userId: string, position: PhotoPosition, photoUrl: string, weekNumber: number) => Promise<boolean>;
  deletePhoto: (photoId: string, photoUrl: string) => Promise<boolean>;
  loadHydration: (userId: string) => Promise<void>;
  loadHydrationWeek: (userId: string) => Promise<void>;
  /** `goalMl` es la meta del día: queda guardada con el registro, que también ve el entrenador. */
  addWater: (userId: string, ml: number, goalMl: number) => Promise<number | null>;
  reset: () => void;
}

export const useProgressStore = create<ProgressState>()(
  persist(
    (set, get) => ({
  measurements: [],
  measurementsLoading: false,
  measurementsFailed: false,
  photos: [],
  photosLoading: false,
  photosFailed: false,
  hydrationToday: null,
  hydrationLoading: false,
  hydrationWeek: [],
  steps: 0,
  healthConnected: false,

  setSteps: (steps) => set({ steps }),
  setHealthConnected: (v) => set({ healthConnected: v }),

  loadMeasurements: async (userId) => {
    set({ measurementsLoading: true, measurementsFailed: false });
    try {
      await staleWhileRevalidate<BodyMeasurementRow[]>(
        `progress:measurements:${userId}`,
        async () => {
          const { data, error } = await supabase
            .from('body_measurements')
            .select('*')
            .eq('user_id', userId)
            .order('date', { ascending: false })
            .limit(1000);
          if (error) throw error;
          let rows = data ?? [];
          rows = await backfillWeightFromConsultation(userId, rows, async (payload) => {
            const { data: saved, error: upsertError } = await supabase
              .from('body_measurements')
              .upsert(payload, { onConflict: 'user_id,date' })
              .select()
              .single();
            if (upsertError) return null;
            return saved;
          });
          return rows;
        },
        (data) => set({ measurements: data, measurementsLoading: false })
      );
    } catch {
      set({ measurementsLoading: false, measurementsFailed: true });
    }
  },

  saveMeasurement: async (userId, data) => {
    try {
      const date = data.date ?? todayISO();
      const rows = get().measurements;
      const existing = rows.find((row) => row.date === date);
      const gender = data.gender ?? existing?.gender ?? rows.find((row) => row.gender)?.gender ?? null;
      const payload = mergeMeasurementFields(existing, { ...data, gender }, userId, date);
      if (!validateBodyMeasurements(payload).ok) return false;

      const rest = rows.filter((row) => row.date !== date);
      if (isEmptyMeasurement(payload)) {
        // Se borró la última medida del día: no queda nada que guardar.
        const { error } = await supabase.from('body_measurements').delete().eq('user_id', userId).eq('date', date);
        if (error) throw error;
        set({ measurements: rest });
      } else {
        const { data: saved, error } = await supabase.from('body_measurements').upsert(payload, { onConflict: 'user_id,date' }).select().single();
        if (error) throw error;
        set({ measurements: [saved, ...rest].sort((a, b) => (a.date < b.date ? 1 : -1)) });
      }
      await invalidateCache(`progress:measurements:${userId}`);
      return true;
    } catch (error) {
      if (__DEV__) console.warn('[measurements] save failed', error);
      return false;
    }
  },

  loadPhotos: async (userId) => {
    set({ photosLoading: true, photosFailed: false });
    try {
      const { data, error } = await supabase
        .from('progress_photos')
        .select('*')
        .eq('user_id', userId)
        .order('recorded_at', { ascending: false });
      if (error) throw error;
      set({ photos: data, photosLoading: false });
    } catch {
      set({ photosLoading: false, photosFailed: true });
    }
  },

  addPhoto: async (userId, position, photoUrl, weekNumber) => {
    try {
      const { data, error } = await supabase
        .from('progress_photos')
        .insert({ user_id: userId, position, photo_url: photoUrl, week_number: weekNumber, recorded_at: todayISO() })
        .select()
        .single();
      if (error) throw error;
      set({ photos: [data, ...get().photos] });
      return true;
    } catch {
      return false;
    }
  },

  deletePhoto: async (photoId, photoUrl) => {
    const previous = get().photos;
    // Optimista: la sacamos de la UI al instante.
    set({ photos: previous.filter((p) => p.id !== photoId) });
    try {
      const { error } = await supabase.from('progress_photos').delete().eq('id', photoId);
      if (error) throw error;
      await deletePrivateImage('progress-photos', photoUrl);
      return true;
    } catch {
      set({ photos: previous }); // revertir si falla
      return false;
    }
  },

  loadHydration: async (userId) => {
    set({ hydrationLoading: true });
    const date = todayISO();
    try {
      await staleWhileRevalidate<HydrationLogRow | null>(
        `hydration:${userId}:${date}`,
        async () => {
          const { data, error } = await supabase
            .from('hydration_logs')
            .select('*')
            .eq('user_id', userId)
            .eq('date', date)
            .maybeSingle();
          if (error) throw error;
          return data;
        },
        (data) => set({ hydrationToday: data, hydrationLoading: false })
      );
    } catch {
      set({ hydrationLoading: false });
    }
  },

  loadHydrationWeek: async (userId) => {
    const today = todayISO();
    try {
      await staleWhileRevalidate<HydrationLogRow[]>(
        `hydration:week:${userId}:${today}`,
        async () => {
          const { data, error } = await supabase
            .from('hydration_logs')
            .select('*')
            .eq('user_id', userId)
            .gte('date', addDays(today, -6))
            .lte('date', today)
            .order('date', { ascending: true });
          if (error) throw error;
          return data ?? [];
        },
        (data) => set({ hydrationWeek: data })
      );
    } catch {
      // El gráfico semanal es secundario: si falla, queda vacío.
    }
  },

  addWater: async (userId, ml, goalMl) => {
    const prev = get().hydrationToday;
    const totalMl = Math.max(0, (prev?.total_ml ?? 0) + ml);
    // Optimistic: update UI immediately before the server round-trip
    const optimistic = prev
      ? { ...prev, total_ml: totalMl, goal_ml: goalMl, updated_at: new Date().toISOString() }
      : ({ id: 'optimistic', user_id: userId, date: todayISO(), total_ml: totalMl, goal_ml: goalMl } as HydrationLogRow);
    const prevWeek = get().hydrationWeek;
    const patchWeek = (row: HydrationLogRow) => [
      ...get().hydrationWeek.filter((r) => r.date !== row.date),
      row,
    ].sort((a, b) => (a.date < b.date ? -1 : 1));
    set({ hydrationToday: optimistic, hydrationWeek: patchWeek(optimistic) });
    try {
      const { data, error } = await supabase
        .from('hydration_logs')
        .upsert(
          { user_id: userId, date: todayISO(), total_ml: totalMl, goal_ml: goalMl },
          { onConflict: 'user_id,date' }
        )
        .select()
        .single();
      if (error) throw error;
      set({ hydrationToday: data, hydrationWeek: patchWeek(data) });
      return data.total_ml;
    } catch {
      set({ hydrationToday: prev, hydrationWeek: prevWeek }); // revert on failure
      return null;
    }
  },

  reset: () => set({
    measurements: [],
    measurementsLoading: false,
    measurementsFailed: false,
    photos: [],
    photosLoading: false,
    photosFailed: false,
    hydrationToday: null,
    hydrationLoading: false,
    hydrationWeek: [],
    steps: 0,
  }),
    }),
    {
      name: 'reset-fitness-progress',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        healthConnected: state.healthConnected,
      }),
    },
  ),
);
