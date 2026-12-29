import { create } from 'zustand';
import type { FollowState, SocialMe, SocialPerson } from '@reset-fitness/shared';
import { fetchMe, follow, saveSocialSettings, unfollow, type SocialSettings } from '../services/social';

interface SocialState {
  me: SocialMe | null;
  failed: boolean;
  /** Cambios hechos en esta sesión, para que todas las pantallas muestren lo mismo. */
  followById: Record<string, FollowState>;
  loadMe: () => Promise<void>;
  save: (patch: SocialSettings) => Promise<'ok' | 'username_taken' | 'error'>;
  /** Quién ve los entrenamientos nuevos: lo último que se eligió al terminar uno. */
  rememberVisibility: (userId: string, value: SocialMe['default_visibility']) => Promise<void>;
  setFollow: (person: Pick<SocialPerson, 'id' | 'is_private'>, value: boolean) => Promise<boolean>;
  forget: (userId: string) => void;
  reset: () => void;
}

export const useSocialStore = create<SocialState>((set, get) => ({
  me: null,
  failed: false,
  followById: {},

  loadMe: async () => {
    try {
      set({ me: await fetchMe(), failed: false });
    } catch {
      set({ failed: true });
    }
  },

  save: async (patch) => {
    const before = get().me;
    if (!before) return 'error';
    set({ me: { ...before, ...patch } });
    const result = await saveSocialSettings(before.user_id, patch);
    if (result !== 'ok') set({ me: before });
    else if (patch.is_private === false) void get().loadMe();
    return result;
  },

  rememberVisibility: async (userId, value) => {
    // No hace falta tener el perfil cargado: al terminar un entrenamiento puede no estarlo.
    const result = await saveSocialSettings(userId, { default_visibility: value });
    if (result === 'ok') set((s) => (s.me ? { me: { ...s.me, default_visibility: value } } : s));
  },

  setFollow: async (person, value) => {
    const before = get().followById[person.id];
    const put = (state: FollowState | undefined) => set((s) => {
      const next = { ...s.followById };
      if (state) next[person.id] = state;
      else delete next[person.id];
      return { followById: next };
    });
    put(value ? (person.is_private ? 'pending' : 'accepted') : 'none');
    try {
      if (value) put(await follow(person.id));
      else await unfollow(person.id);
      void get().loadMe();
      return true;
    } catch {
      put(before);
      return false;
    }
  },

  forget: (userId) => set((s) => ({ followById: { ...s.followById, [userId]: 'none' } })),
  reset: () => set({ me: null, failed: false, followById: {} }),
}));

export function useFollowState(person: Pick<SocialPerson, 'id' | 'follow'>): FollowState {
  return useSocialStore((s) => s.followById[person.id]) ?? person.follow;
}
