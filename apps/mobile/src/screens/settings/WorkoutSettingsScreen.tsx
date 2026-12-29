import React, { useState } from 'react';
import { ListRow } from '../../components/common';
import { RestPickerSheet } from '../../components/training/live/RestPickerSheet';
import { formatRestCountdown } from '../../lib/trainingSession';
import { useTranslation } from '../../stores/i18nStore';
import { useWorkoutPrefs } from '../../stores/workoutPrefsStore';
import { SettingsPage } from './SettingsPage';

export function WorkoutSettingsScreen(): React.JSX.Element {
  const { t } = useTranslation();
  const s = t.settings;
  const prefs = useWorkoutPrefs();
  const [picking, setPicking] = useState(false);
  return (
    <SettingsPage title={s.workouts}>
      <ListRow label={s.rest_default} sub={s.rest_default_sub} value={prefs.defaultRest ? formatRestCountdown(prefs.defaultRest) : s.off} onPress={() => setPicking(true)} />
      <ListRow label={s.rest_sound} toggle={{ value: prefs.restSound, onChange: (restSound) => prefs.set({ restSound }) }} />
      <ListRow label={s.push_rest} sub={s.push_rest_sub} toggle={{ value: prefs.restNotification, onChange: (restNotification) => prefs.set({ restNotification }) }} />
      <ListRow label={s.keep_awake} sub={s.keep_awake_sub} toggle={{ value: prefs.keepAwake, onChange: (keepAwake) => prefs.set({ keepAwake }) }} />
      <ListRow label={s.units} value={s.units_value} />
      <RestPickerSheet visible={picking} title={s.rest_default} value={prefs.defaultRest} allowOff onPick={(defaultRest) => prefs.set({ defaultRest })} onClose={() => setPicking(false)} />
    </SettingsPage>
  );
}
