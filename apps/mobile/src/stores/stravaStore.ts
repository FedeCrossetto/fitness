import * as WebBrowser from 'expo-web-browser';
import { create } from 'zustand';
import type { StravaActivityRow } from '@reset-fitness/shared/types/database';
import { supabase } from '../lib/supabase';

const RETURN_URL = 'reset-fitness://strava';
/** Como mucho una sincronización automática cada 30 minutos; el webhook trae lo nuevo. */
const AUTO_SYNC_MS = 30 * 60 * 1000;

export type StravaError = 'not_configured' | 'missing_scope' | 'in_use' | 'generic';
type StravaResponse = { ok?: boolean; url?: string; configured?: boolean; error?: string };

async function call(body: Record<string, unknown>): Promise<StravaResponse> {
  const { data, error } = await supabase.functions.invoke<StravaResponse>('strava', { body });
  return error ? { error: 'generic' } : data ?? { error: 'generic' };
}

function toError(code: string | undefined): StravaError {
  return code === 'not_configured' || code === 'missing_scope' || code === 'in_use' ? code : 'generic';
}

interface StravaState {
  /** `false` mientras no se sepa que Strava está habilitado: no se muestra nada. */
  available: boolean;
  connected: boolean;
  /** Dio permiso para crear actividades en su cuenta. */
  canUpload: boolean;
  activities: StravaActivityRow[];
  busy: boolean;
  load: () => Promise<void>;
  /** Devuelve el error a mostrar, 'cancelled' si cerró Strava, o `null` si quedó conectado. */
  connect: () => Promise<StravaError | 'cancelled' | null>;
  disconnect: () => Promise<boolean>;
  sync: () => Promise<boolean>;
  /** Sube un entrenamiento terminado. `start` es cuándo empezó. */
  upload: (logId: string, start: Date) => Promise<boolean>;
  reset: () => void;
}

const EMPTY = { available: false, connected: false, canUpload: false, activities: [] as StravaActivityRow[], busy: false };

async function fetchActivities(): Promise<StravaActivityRow[]> {
  const { data } = await supabase.from('strava_activities').select('*').order('start_at', { ascending: false }).limit(30);
  return data ?? [];
}

/** Datos de Strava del alumno. No se guardan en el teléfono ni se copian a sus
 * registros: la política de Strava solo permite mostrárselos a su dueño. */
export const useStravaStore = create<StravaState>((set, get) => ({
  ...EMPTY,

  load: async () => {
    const { data, error } = await supabase.rpc('get_my_strava_status');
    if (error || !data) { set(EMPTY); return; }
    if (!data.connected) {
      const { configured } = await call({ action: 'status' });
      set({ ...EMPTY, available: configured === true });
      return;
    }
    set({ available: true, connected: true, canUpload: data.can_upload === true, activities: await fetchActivities() });
    const last = data.last_sync_at ? new Date(data.last_sync_at).getTime() : 0;
    if (Date.now() - last > AUTO_SYNC_MS) await get().sync();
  },

  connect: async () => {
    if (get().busy) return 'cancelled';
    set({ busy: true });
    try {
      const start = await call({ action: 'start' });
      if (!start.url) return toError(start.error);
      const result = await WebBrowser.openAuthSessionAsync(start.url, RETURN_URL);
      if (result.type !== 'success') return 'cancelled';
      const params = new URL(result.url).searchParams;
      if (params.get('error')) return 'cancelled';
      const finish = await call({
        action: 'finish',
        code: params.get('code'),
        state: params.get('state'),
        scope: params.get('scope'),
      });
      if (!finish.ok) return toError(finish.error);
      set({ available: true, connected: true, canUpload: (params.get('scope') ?? '').includes('activity:write'), activities: await fetchActivities() });
      return null;
    } catch {
      return 'generic';
    } finally {
      set({ busy: false });
    }
  },

  disconnect: async () => {
    set({ busy: true });
    const { ok } = await call({ action: 'disconnect' });
    set(ok ? { connected: false, canUpload: false, activities: [], busy: false } : { busy: false });
    return ok === true;
  },

  sync: async () => {
    if (get().busy) return false;
    set({ busy: true });
    const res = await call({ action: 'sync' });
    if (res.error === 'revoked' || res.error === 'not_connected') {
      set({ connected: false, canUpload: false, activities: [], busy: false });
      return false;
    }
    set({ activities: await fetchActivities(), busy: false });
    return res.ok === true;
  },

  upload: async (logId, start) => {
    const local = new Date(start.getTime() - start.getTimezoneOffset() * 60_000).toISOString().slice(0, 19);
    const res = await call({ action: 'upload', log_id: logId, start_local: local });
    if (res.error === 'revoked' || res.error === 'not_connected') set({ connected: false, canUpload: false, activities: [] });
    if (res.error === 'no_permission') set({ canUpload: false });
    return res.ok === true;
  },

  reset: () => set(EMPTY),
}));
