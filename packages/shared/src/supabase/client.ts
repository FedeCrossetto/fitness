import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';

export type ResetFitnessClient = SupabaseClient<Database>;

export interface CreateClientOptions {
  url: string;
  anonKey: string;
  /**
   * Almacenamiento de sesión. En web se usa `window.localStorage` (default de
   * supabase-js); en mobile se inyecta AsyncStorage/SecureStore.
   */
  storage?: {
    getItem: (key: string) => Promise<string | null> | string | null;
    setItem: (key: string, value: string) => Promise<void> | void;
    removeItem: (key: string) => Promise<void> | void;
  };
  /** Web OAuth callback: parsea tokens de la URL al volver de Google. */
  detectSessionInUrl?: boolean;
  flowType?: 'implicit' | 'pkce';
}

/**
 * Le da un nombre propio a cada canal de avisos en vivo. Si el nombre se repite, supabase-js
 * devuelve el canal anterior, y agregarle filtros a uno ya suscripto tira un error que cierra
 * la pantalla: pasa al reabrirla enseguida o si dos pantallas escuchan lo mismo.
 */
export function withOwnChannels(client: ResetFitnessClient): ResetFitnessClient {
  const open = client.channel.bind(client);
  let count = 0;
  client.channel = (name, options) => open(`${name}:${++count}`, options);
  return client;
}

/**
 * Fábrica de cliente Supabase tipada y compartida entre mobile y web.
 * Cada app provee su url/anonKey desde sus propias variables de entorno.
 */
export function createResetFitnessClient({ url, anonKey, storage, detectSessionInUrl, flowType }: CreateClientOptions): ResetFitnessClient {
  return withOwnChannels(createClient<Database>(url, anonKey, {
    auth: {
      ...(storage ? { storage } : {}),
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: detectSessionInUrl ?? false,
      flowType: flowType ?? 'pkce',
    },
  }));
}
