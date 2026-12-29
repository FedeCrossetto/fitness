import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MentoriaWaitStackParamList } from '../../types/navigation';
import { spacing, useTheme } from '../../theme';
import { AppText, Avatar, ListRow } from '../../components/common';
import { changeAvatar } from '../../services/avatar';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useUiStore } from '../../stores/uiStore';
import { SettingsPage } from '../settings/SettingsPage';

/** Perfil mínimo mientras espera la reunión con el coach: el resto de la app todavía no aplica. */
export function MentoriaWaitProfileScreen({ navigation }: NativeStackScreenProps<MentoriaWaitStackParamList, 'Profile'>): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const profile = useAuthStore((s) => s.profile);
  const signOut = useAuthStore((s) => s.signOut);
  const [uploading, setUploading] = useState(false);

  const onAvatar = async () => {
    if (!profile || uploading) return;
    const ok = await changeAvatar(profile.id, () => setUploading(true));
    setUploading(false);
    if (ok !== null) useUiStore.getState().showToast(ok ? 'success' : 'error', ok ? t.profile.avatar_updated : t.profile.avatar_error);
  };
  const onSignOut = () => Alert.alert(t.profile.sign_out, t.profile.sign_out_confirm, [
    { text: t.ui.cancel, style: 'cancel' },
    { text: t.profile.sign_out, style: 'destructive', onPress: () => void signOut() },
  ]);

  return (
    <SettingsPage title={t.profile.title}>
      <Pressable accessibilityRole="button" onPress={() => void onAvatar()} style={styles.avatar}>
        <Avatar name={profile?.full_name} imageUrl={profile?.avatar_url} size={104} />
        {uploading ? <ActivityIndicator color={colors.primary.default} /> : <AppText variant="body14SemiBold" color={colors.primary.default}>{t.social.change_picture}</AppText>}
        <AppText variant="h3" color={colors.text.primary} align="center">{profile?.full_name ?? ''}</AppText>
      </Pressable>
      <ListRow icon="person-outline" label={t.settings.account} onPress={() => navigation.navigate('AccountSettings')} />
      <ListRow icon="log-out-outline" label={t.profile.sign_out} danger onPress={onSignOut} />
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md },
});
