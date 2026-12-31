import { supabase } from '../lib/supabase';
import { useAuthStore } from '../stores/authStore';
import { currentTexts } from '../stores/i18nStore';
import { pickPhoto } from './pickPhoto';
import { uploadAvatar } from './storage';

export const pickAvatar = (): Promise<string | null> => pickPhoto(currentTexts().social.change_picture, { aspect: [1, 1] });

/** Elegir, subir y guardar la foto de perfil. null = canceló. */
export async function changeAvatar(userId: string, onStart: () => void): Promise<boolean | null> {
  const uri = await pickAvatar();
  if (!uri) return null;
  onStart();
  return saveAvatar(userId, uri);
}

export async function saveAvatar(userId: string, uri: string): Promise<boolean> {
  try {
    const { error } = await supabase.from('profiles').update({ avatar_url: await uploadAvatar(userId, uri) }).eq('id', userId);
    if (error) return false;
    await useAuthStore.getState().refreshProfile();
    return true;
  } catch {
    return false;
  }
}
