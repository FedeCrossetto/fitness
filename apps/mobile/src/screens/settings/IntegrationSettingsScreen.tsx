import React from 'react';
import { Alert, Platform } from 'react-native';
import * as Device from 'expo-device';
import { ListRow } from '../../components/common';
import { GarminSyncCard } from '../../components/health/GarminSyncCard';
import { StravaCard } from '../../components/health/Strava';
import { useStepsAutoSync } from '../../hooks/useStepsAutoSync';
import { isExpoGo } from '../../services/health';
import { showPlatformHealthError } from '../../services/healthPlatform';
import { connectTodaySteps } from '../../services/steps';
import { useAuthStore } from '../../stores/authStore';
import { useGoalsStore } from '../../stores/goalsStore';
import { useTranslation } from '../../stores/i18nStore';
import { useProgressStore } from '../../stores/progressStore';
import { useUiStore } from '../../stores/uiStore';
import { SettingsPage } from './SettingsPage';

const ios = Platform.OS === 'ios';

export function IntegrationSettingsScreen(): React.JSX.Element {
  const { t } = useTranslation();
  const p = t.profile;
  const userId = useAuthStore((s) => s.session?.user.id);
  const { healthConnected, setHealthConnected, setSteps } = useProgressStore();
  const syncAutoGoal = useGoalsStore((s) => s.syncAutoGoal);
  useStepsAutoSync(userId, syncAutoGoal);

  const onHealth = async (value: boolean) => {
    if (!value) {
      setHealthConnected(false);
      setSteps(0);
      Alert.alert(p.health_disc_title, ios ? p.health_disc_ios : p.health_disc_and, [{ text: p.ok }]);
      return;
    }
    const result = await connectTodaySteps();
    if (!result.ok) { void showPlatformHealthError(result, p); return; }
    setHealthConnected(true);
    setSteps(result.steps);
    if (userId) void syncAutoGoal(userId, 'steps', result.steps);
    useUiStore.getState().showToast('success', ios ? p.health_ok_ios : p.health_ok_android);
  };

  return (
    <SettingsPage title={t.settings.integrations}>
      <ListRow
        icon={ios ? 'heart-outline' : 'walk-outline'}
        label={ios ? p.apple_health : p.health_connect}
        sub={!Device.isDevice ? p.simulator_warn : isExpoGo ? p.native_required : ios ? p.health_sub_ios : p.health_sub_android}
        toggle={{ value: healthConnected, disabled: !Device.isDevice || isExpoGo, onChange: (value) => void onHealth(value) }}
      />
      <GarminSyncCard />
      <StravaCard />
    </SettingsPage>
  );
}
