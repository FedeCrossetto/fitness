import React, { useCallback, useState } from 'react';
import { Alert, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { NotifyKey } from '@reset-fitness/shared';
import { ListLabel, ListRow } from '../../components/common';
import {
  cancelReminder, disablePushMessages, enablePushMessages, getNotificationPermissionStatus, isPushMessagesEnabled, openNotificationSettings, scheduleDailyReminder,
} from '../../services/notifications';
import { useWaterStatus } from '../../hooks/useWaterStatus';
import type { ProfileStackParamList } from '../../types/navigation';
import { useHasCoach, useIsFree } from '../../stores/accessStore';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useSocialStore } from '../../stores/socialStore';
import { useUiStore } from '../../stores/uiStore';
import { useWorkoutPrefs } from '../../stores/workoutPrefsStore';
import { SettingsPage } from './SettingsPage';

const REMINDERS = [
  { key: 'reset-fitness:reminder:entreno', text: 'gym', hour: 18 },
  { key: 'reset-fitness:reminder:comidas', text: 'food', hour: 13 },
] as const;

export function NotificationSettingsScreen(): React.JSX.Element {
  const { t } = useTranslation();
  const s = t.settings;
  const userId = useAuthStore((state) => state.session?.user.id);
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();
  const { text: nextWater } = useWaterStatus();
  const { me, loadMe, save } = useSocialStore();
  const prefs = useWorkoutPrefs();
  // Las comidas son de Pro. Si el aviso quedó prendido, se tiene que poder apagar.
  const free = useIsFree();
  const hasCoach = useHasCoach();
  const [push, setPush] = useState<boolean | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [reminders, setReminders] = useState<Record<string, boolean>>({});
  const toast = useUiStore.getState().showToast;

  const load = useCallback(async () => {
    const [enabled, permission, saved] = await Promise.all([isPushMessagesEnabled(), getNotificationPermissionStatus(), AsyncStorage.multiGet(REMINDERS.map((r) => r.key))]);
    setPush(enabled && permission === 'granted');
    setBlocked(permission === 'denied');
    setReminders(Object.fromEntries(saved.map(([key, value]) => [key, value === 'true'])));
  }, []);
  useFocusEffect(useCallback(() => {
    void load();
    void loadMe();
    // Vuelve de los ajustes del teléfono con el permiso cambiado.
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') void load(); });
    return () => subscription.remove();
  }, [load, loadMe]));

  const onPush = async (value: boolean) => {
    if (!userId) return;
    setPush(value);
    if (!value) { await disablePushMessages(userId); return; }
    const result = await enablePushMessages(userId);
    if (result === 'enabled') return;
    setPush(false);
    if (result === 'denied') setBlocked(true);
    else if (result === 'missing_apns') Alert.alert(s.notifications, t.profile.push_messages_rebuild);
    else toast('error', result === 'simulator' ? t.profile.push_messages_sim : t.profile.push_messages_error);
  };
  const onReminder = async ({ key, text, hour }: (typeof REMINDERS)[number], value: boolean) => {
    setReminders((prev) => ({ ...prev, [key]: value }));
    try {
      if (value) await scheduleDailyReminder(key, t.profile[`reminder_${text}_ttl`], t.profile[`reminder_${text}_bdy`], hour, 0);
      else await cancelReminder(key);
      await AsyncStorage.setItem(key, String(value));
    } catch {
      setReminders((prev) => ({ ...prev, [key]: !value }));
      toast('error', t.profile.reminder_error);
    }
  };
  const onNotify = async (key: NotifyKey, value: boolean) => {
    if (me && await save({ notify: { ...me.notify, [key]: value } }) !== 'ok') toast('error', t.social.action_error);
  };

  const people: [NotifyKey, string][] = [['follow', s.push_follow], ['like', s.push_like], ['comment', s.push_comment], ['discussion', s.push_discussion], ...(hasCoach ? [['community', s.push_community] as [NotifyKey, string]] : [])];
  return (
    <SettingsPage title={s.notifications}>
      {blocked ? <ListRow icon="notifications-off-outline" danger label={s.push_off} sub={t.social.open_settings} onPress={openNotificationSettings} /> : null}
      <ListLabel>{s.push_general}</ListLabel>
      <ListRow label={s.push_on} sub={s.push_on_sub} toggle={{ value: push === true, disabled: push === null || !Device.isDevice, onChange: (value) => void onPush(value) }} />
      <ListRow label={s.push_rest} sub={s.push_rest_sub} toggle={{ value: prefs.restNotification, onChange: (value) => prefs.set({ restNotification: value }) }} />
      {me ? (
        <>
          <ListLabel>{s.push_people}</ListLabel>
          {people.map(([key, label]) => <ListRow key={key} label={label} toggle={{ value: me.notify[key] !== false, disabled: push !== true, onChange: (value) => void onNotify(key, value) }} />)}
        </>
      ) : null}
      <ListLabel>{s.push_reminders}</ListLabel>
      <ListRow label={t.hydration.reminder} sub={nextWater ?? t.hydration.reminder_sub} onPress={() => navigation.navigate('WaterSettings')} />
      {REMINDERS.filter(({ key, text }) => text !== 'food' || !free || reminders[key]).map((reminder) => (
        <ListRow
          key={reminder.key}
          label={t.profile[`reminder_${reminder.text}_lbl`]}
          sub={t.profile[`reminder_${reminder.text}_cap`]}
          toggle={{ value: reminders[reminder.key] === true, onChange: (value) => void onReminder(reminder, value) }}
        />
      ))}
    </SettingsPage>
  );
}
