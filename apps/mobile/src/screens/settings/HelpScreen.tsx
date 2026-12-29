import React from 'react';
import { StyleSheet } from 'react-native';
import Constants from 'expo-constants';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { spacing, useTheme } from '../../theme';
import { Accordion, AppText, ListLabel, ListRow } from '../../components/common';
import { openPrivacyPolicy, openTermsAndConditions } from '../../lib/legalLinks';
import { useTranslation } from '../../stores/i18nStore';
import type { ProfileStackParamList } from '../../types/navigation';
import { SettingsPage } from './SettingsPage';

type Props = NativeStackScreenProps<ProfileStackParamList, 'Help'>;

export function HelpScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  return (
    <SettingsPage title={t.settings.help_section}>
      <Accordion items={t.settings.faq} />
      <ListLabel>{t.plans.faq_title}</ListLabel>
      <Accordion items={t.plans.faq} />
      <ListRow icon="chatbubble-outline" label={t.settings.contact_coach} onPress={() => navigation.navigate('CoachChat')} />
      <ListRow icon="document-text-outline" label={t.settings.terms} onPress={openTermsAndConditions} />
      <ListRow icon="shield-checkmark-outline" label={t.settings.privacy_policy} onPress={openPrivacyPolicy} />
      <AppText variant="body12" color={colors.text.tertiary} align="center" style={styles.version}>{i18n(t.settings.about, { v: Constants.expoConfig?.version ?? '' })}</AppText>
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  version: { marginTop: spacing.xl },
});
