import { create } from 'zustand';
import type { AccessTier } from '@reset-fitness/shared';
import { readCache, writeCache } from '../lib/cache';
import { supabase } from '../lib/supabase';

interface AccessState {
  /** null = todavía no se sabe. En ese caso la app no bloquea ni limita nada. */
  tier: AccessTier | null;
  /** Cuándo vence el plan: en ese momento hay que volver a preguntar. */
  until: string | null;
  refresh: (userId: string) => Promise<void>;
  /** Lo último que se supo, guardado en el teléfono. */
  restore: (userId: string) => Promise<void>;
  reset: () => void;
}

const cacheKey = (userId: string): string => `access:${userId}`;

/** Qué incluye la cuenta: gratis, R3SET Pro o plan con entrenador. Lo decide el servidor. */
export const useAccessStore = create<AccessState>((set, get) => ({
  tier: null,
  until: null,
  refresh: async (userId) => {
    const { data, error } = await supabase.rpc('my_access');
    if (error || !data) {
      if (__DEV__) console.warn('[access]', error?.message);
      if (!get().tier) await get().restore(userId);
      return;
    }
    const access = { tier: data.tier, until: data.until };
    set(access);
    void writeCache(cacheKey(userId), access);
  },
  restore: async (userId) => {
    const saved = await readCache<Pick<AccessState, 'tier' | 'until'>>(cacheKey(userId));
    if (saved) set(saved);
  },
  reset: () => set({ tier: null, until: null }),
}));

/** Tiene un plan con entrenador (o todavía no se sabe). */
export const useHasCoach = (): boolean => useAccessStore((s) => s.tier === 'coach' || s.tier === null);

/** Versión gratis: hay límites. */
export const useIsFree = (): boolean => useAccessStore((s) => s.tier === 'free');
