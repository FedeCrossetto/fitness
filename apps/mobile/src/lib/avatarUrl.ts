import { supabase } from './supabase';

/** Convierte avatar_url de perfil en URL cargable (pública o path en bucket avatars). */
export function resolveAvatarUrl(avatarUrl: string | null | undefined): string | null {
  if (!avatarUrl?.trim()) return null;
  const value = avatarUrl.trim();
  // Con esquema ya se puede cargar: una dirección web o una foto del teléfono que todavía no se subió.
  if (/^[a-z]+:/i.test(value)) {
    return value;
  }
  const path = value.replace(/^avatars\//, '');
  const { data } = supabase.storage.from('avatars').getPublicUrl(path);
  return data.publicUrl;
}
