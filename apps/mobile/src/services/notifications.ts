import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Linking, Platform } from 'react-native';
import { i } from '@reset-fitness/shared';
import { todayISO } from '../lib/dates';
import { supabase } from '../lib/supabase';
import { currentTexts } from '../stores/i18nStore';

export const PUSH_MESSAGES_PREF_KEY = 'reset-fitness:push-messages-enabled';
const PUSH_TOKEN_KEY = 'reset-fitness:push-token';

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    // Con la app abierta, el cambio de paso, el fin del descanso y el de una meta ya los avisa la pantalla.
    const show = !['cardio_step', 'rest_end', 'goal_end'].includes(String(notification.request.content.data?.type));
    return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
  },
});

/** Con quién es la charla: solo en los avisos que le llegan al entrenador. */
export interface MessageNotice {
  clientId?: string;
  name?: string | null;
}

/** El mensaje nuevo de un grupo. */
export interface CommunityNotice {
  communityId: string;
  name?: string;
  avatarUrl?: string | null;
  auto?: boolean;
}

/** Escucha taps de notificación y despacha al destino correcto. */
export function listenToNotificationTaps(handlers: {
  onMessage: (notice: MessageNotice) => void;
  onPlan?: () => void;
  onPayment?: () => void;
  onAchievement?: () => void;
  onProgress?: () => void;
  onSocial?: () => void;
  onCommunity?: (notice: CommunityNotice) => void;
  onWater?: () => void;
}): () => void {
  function dispatch(resp: Notifications.NotificationResponse | null): void {
    const data = resp?.notification.request.content.data;
    switch (data?.type) {
      case 'message': handlers.onMessage(data as MessageNotice); break;
      case 'plan': handlers.onPlan?.(); break;
      case 'payment': handlers.onPayment?.(); break;
      case 'achievement': handlers.onAchievement?.(); break;
      case 'progress': handlers.onProgress?.(); break;
      case 'social': handlers.onSocial?.(); break;
      case 'water': handlers.onWater?.(); break;
      case 'community': handlers.onCommunity?.(data as unknown as CommunityNotice); break;
    }
  }

  void Notifications.getLastNotificationResponseAsync().then(dispatch);

  const sub = Notifications.addNotificationResponseReceivedListener(dispatch);
  return () => sub.remove();
}

export async function isPushMessagesEnabled(): Promise<boolean> {
  const value = await AsyncStorage.getItem(PUSH_MESSAGES_PREF_KEY);
  return value !== 'false';
}

export async function getNotificationPermissionStatus(): Promise<Notifications.PermissionStatus> {
  const { status } = await Notifications.getPermissionsAsync();
  return status;
}

export async function requestNotificationPermissions(): Promise<Notifications.PermissionStatus> {
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return existing;

  const { status } = await Notifications.requestPermissionsAsync({
    ios: {
      allowAlert: true,
      allowBadge: true,
      allowSound: true,
    },
  });
  return status;
}

async function ensureAndroidChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('messages', {
    name: 'Mensajes',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#FFFFFF',
    sound: 'default',
    enableVibrate: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
  await Notifications.setNotificationChannelAsync('reminders', {
    name: 'Recordatorios',
    importance: Notifications.AndroidImportance.DEFAULT,
    lightColor: '#FFFFFF',
  });
}

export type EnablePushResult = 'enabled' | 'denied' | 'simulator' | 'missing_apns' | 'error';

function isMissingApnsEntitlement(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('aps-environment');
}

/** Pide permisos, obtiene el Expo push token y lo registra en la DB. */
export async function registerPushToken(userId: string): Promise<EnablePushResult> {
  if (!Device.isDevice) return 'simulator';

  await ensureAndroidChannels();

  const status = await requestNotificationPermissions();
  if (status !== 'granted') {
    console.warn('[push] Permiso de notificaciones no concedido:', status);
    return status === 'denied' ? 'denied' : 'error';
  }

  const projectId: string | undefined =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) {
    console.warn('[push] Falta EAS projectId en app.json');
    return 'error';
  }

  let expoToken: string;
  try {
    const token = await Notifications.getExpoPushTokenAsync({ projectId });
    expoToken = token.data;
  } catch (err) {
    console.warn('[push] No se pudo obtener Expo push token:', err);
    if (isMissingApnsEntitlement(err)) return 'missing_apns';
    return 'error';
  }

  const { error } = await supabase.from('push_tokens').upsert(
    {
      user_id: userId,
      expo_token: expoToken,
      platform: Platform.OS,
      device_id: Device.modelId ?? Device.modelName ?? null,
      is_active: true,
    },
    { onConflict: 'user_id,expo_token' },
  );

  if (error) {
    console.warn('[push] Error guardando token:', error.message);
    return 'error';
  }

  await AsyncStorage.setItem(PUSH_TOKEN_KEY, expoToken);
  return 'enabled';
}

/** Al cerrar sesión: este teléfono deja de recibir los avisos de la cuenta. */
export async function unregisterPushToken(userId: string): Promise<void> {
  const token = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
  if (!token) return;
  await supabase.from('push_tokens').update({ is_active: false }).eq('user_id', userId).eq('expo_token', token);
}

export async function deactivatePushTokens(userId: string): Promise<void> {
  await supabase.from('push_tokens').update({ is_active: false }).eq('user_id', userId);
}

/** Registra push si el usuario lo tiene habilitado en ajustes de la app. */
export async function syncPushRegistration(userId: string): Promise<void> {
  if (!(await isPushMessagesEnabled())) return;
  await registerPushToken(userId);
}

export async function enablePushMessages(userId: string): Promise<EnablePushResult> {
  await AsyncStorage.setItem(PUSH_MESSAGES_PREF_KEY, 'true');
  return registerPushToken(userId);
}

export async function disablePushMessages(userId: string): Promise<void> {
  await AsyncStorage.setItem(PUSH_MESSAGES_PREF_KEY, 'false');
  await deactivatePushTokens(userId);
}

export function openNotificationSettings(): void {
  void Linking.openSettings();
}

export async function scheduleDailyReminder(
  identifier: string,
  title: string,
  body: string,
  hour: number,
  minute: number,
): Promise<void> {
  await ensureAndroidChannels();
  await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => undefined);
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: { title, body, sound: false },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      channelId: Platform.OS === 'android' ? 'reminders' : undefined,
    },
  });
}

export async function cancelReminder(identifier: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => undefined);
}

const RENEWAL_NOTIF_PREFIX = 'reset-fitness:renewal-notified:';

/**
 * Popup local (no requiere backend) avisando que el plan está por vencer.
 * Se dispara como mucho una vez por día por suscripción, para no repetir el
 * aviso en cada apertura de la app dentro de la ventana de 7 días.
 */
export async function notifyPlanExpiringSoon(subscriptionId: string, daysLeft: number): Promise<void> {
  const today = todayISO();
  const key = `${RENEWAL_NOTIF_PREFIX}${subscriptionId}:${today}`;
  if (await AsyncStorage.getItem(key)) return;

  const t = currentTexts().ui;

  await ensureAndroidChannels();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: t.renew_title,
      body: daysLeft === 1 ? t.renew_tomorrow : i(t.renew_days, { n: daysLeft }),
      data: { type: 'plan' },
      sound: 'default',
    },
    trigger: null,
  });
  await AsyncStorage.setItem(key, '1');
}
