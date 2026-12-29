import React, { useCallback, useState } from 'react';
import { Alert, Platform, StyleSheet } from 'react-native';
import Constants from 'expo-constants';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { spacing, useTheme } from '../../theme';
import { AppText, ListLabel, ListRow } from '../../components/common';
import { openPrivacyPolicy, openTermsAndConditions } from '../../lib/legalLinks';
import { openPlans } from '../../navigation/navigationRef';
import { hasPendingMentoriaEvaluation } from '../../services/evaluationGate';
import { fetchSubscription, isLive, type SubscriptionWithPlan } from '../../services/payments';
import { useAccessStore } from '../../stores/accessStore';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import type { ProfileStackParamList } from '../../types/navigation';
import { SettingsPage } from './SettingsPage';

type Props = NativeStackScreenProps<ProfileStackParamList, 'Settings'>;

/** Todo el menú de la tuerca del perfil. */
export function SettingsScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const s = t.settings;
  const profile = useAuthStore((state) => state.profile);
  const signOut = useAuthStore((state) => state.signOut);
  const tier = useAccessStore((state) => state.tier);
  const [subscription, setSubscription] = useState<SubscriptionWithPlan | null>(null);
  const [applied, setApplied] = useState(false);
  const id = profile?.id;

  useFocusEffect(useCallback(() => {
    if (!id) return;
    let live = true;
    void fetchSubscription(id).then((value) => { if (live) setSubscription(value); }).catch(() => undefined);
    void hasPendingMentoriaEvaluation(id).then((value) => { if (live) setApplied(value); }).catch(() => undefined);
    return () => { live = false; };
  }, [id]));

  const plan = tier === null ? null : tier === 'free' ? t.plans.free : isLive(subscription) ? subscription?.plan?.name ?? t.profile.plan_active : t.profile.plan_active;
  const onSignOut = () => Alert.alert(t.profile.sign_out, t.profile.sign_out_confirm, [
    { text: t.profile.cancel, style: 'cancel' },
    { text: t.profile.sign_out, style: 'destructive', onPress: () => void signOut() },
  ]);

  return (
    <SettingsPage title={s.title}>
      <ListLabel>{s.account}</ListLabel>
      <ListRow icon="person-outline" label={s.profile} onPress={() => navigation.navigate('EditProfile')} />
      <ListRow icon="lock-closed-outline" label={s.account_row} onPress={() => navigation.navigate('AccountSettings')} />
      {profile?.role === 'trainer' ? null : <ListRow icon="card-outline" label={s.subscription} value={plan} onPress={() => navigation.navigate('Subscription')} />}
      <ListRow icon="notifications-outline" label={s.notifications} onPress={() => navigation.navigate('NotificationSettings')} />

      <ListLabel>{s.preferences}</ListLabel>
      <ListRow icon="barbell-outline" label={s.workouts} onPress={() => navigation.navigate('WorkoutSettings')} />
      <ListRow icon="shield-outline" label={s.privacy} onPress={() => navigation.navigate('PrivacySettings')} />
      <ListRow icon="link-outline" label={s.integrations} sub={Platform.OS === 'ios' ? s.connections : s.connections_android} onPress={() => navigation.navigate('IntegrationSettings')} />
      <ListRow icon="color-palette-outline" label={s.appearance} onPress={() => navigation.navigate('AppearanceSettings')} />
      <ListRow icon="download-outline" label={s.export} onPress={() => navigation.navigate('ExportData')} />

      <ListLabel>{s.training}</ListLabel>
      <ListRow icon="flag-outline" label={s.goals} onPress={() => navigation.navigate('Goals')} />
      <ListRow icon="chatbubble-outline" label={s.messages} onPress={() => navigation.navigate('Messages')} />
      <ListRow icon="document-text-outline" label={s.legal} onPress={() => navigation.navigate('LegalPermissions')} />
      {profile?.role === 'trainer' ? <ListRow icon="briefcase-outline" label={s.trainer_panel} onPress={() => navigation.navigate('TrainerPanel')} /> : null}
      {profile?.role === 'client' && subscription?.plan?.plan_type !== 'mentoria' ? (
        <ListRow icon="ribbon-outline" label={s.mentoria} sub={applied ? s.mentoria_applied : undefined} onPress={applied ? undefined : () => openPlans({ view: 'coach' })} />
      ) : null}

      <ListLabel>{s.help_section}</ListLabel>
      <ListRow icon="chatbubble-outline" label={s.contact_coach} onPress={() => navigation.navigate('CoachChat')} />
      <ListRow icon="document-outline" label={s.terms} onPress={openTermsAndConditions} />
      <ListRow icon="shield-checkmark-outline" label={s.privacy_policy} onPress={openPrivacyPolicy} />
      <ListRow icon="log-out-outline" label={t.profile.sign_out} danger onPress={onSignOut} />
      <AppText variant="body12" color={colors.text.tertiary} align="center" style={styles.version}>{i18n(s.about, { v: Constants.expoConfig?.version ?? '' })}</AppText>
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  version: { marginTop: spacing.xl },
});
