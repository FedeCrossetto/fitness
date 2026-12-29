import { Linking } from 'react-native';
import { useCameraPermissions } from 'expo-camera';
import { useAppActive } from './useAppActive';

export interface CameraAccess {
  /** null = todavía no se sabe. */
  granted: boolean | null;
  /** Ya dijeron que no: solo se cambia en los ajustes del teléfono. */
  blocked: boolean;
  /** Pide el permiso o, si está bloqueado, abre esos ajustes. */
  ask: () => void;
}

export function useCameraAccess(): CameraAccess {
  const [permission, request, refresh] = useCameraPermissions();
  const blocked = permission !== null && !permission.granted && !permission.canAskAgain;
  useAppActive(() => { if (blocked) void refresh(); });
  return {
    granted: permission?.granted ?? null,
    blocked,
    ask: () => { void (blocked ? Linking.openSettings() : request()); },
  };
}
