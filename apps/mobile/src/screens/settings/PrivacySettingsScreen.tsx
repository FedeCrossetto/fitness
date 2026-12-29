import React, { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { spacing, useTheme } from '../../theme';
import { AppText, BottomSheet, CardSkeleton, ErrorState, ListRow } from '../../components/common';
import type { SocialSettings } from '../../services/social';
import { useTranslation } from '../../stores/i18nStore';
import { useSocialStore } from '../../stores/socialStore';
import { useUiStore } from '../../stores/uiStore';
import type { ProfileStackParamList } from '../../types/navigation';
import { SettingsPage } from './SettingsPage';

type Props = NativeStackScreenProps<ProfileStackParamList, 'PrivacySettings'>;

export function PrivacySettingsScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const s = t.settings;
  const { me, failed, loadMe, save } = useSocialStore();
  const [picking, setPicking] = useState(false);
  useFocusEffect(useCallback(() => { void loadMe(); }, [loadMe]));

  const put = (patch: SocialSettings) => {
    void save(patch).then((result) => { if (result !== 'ok') useUiStore.getState().showToast('error', t.social.action_error); });
  };
  if (!me) return <SettingsPage title={s.privacy}>{failed ? <ErrorState message={t.social.load_error} onRetry={() => void loadMe()} /> : <CardSkeleton />}</SettingsPage>;

  const visibility = { private: s.only_me, public: s.followers_too };
  return (
    <SettingsPage title={s.privacy}>
      <ListRow label={s.private_profile} sub={s.private_profile_sub} toggle={{ value: me.is_private, onChange: (is_private) => put({ is_private }) }} />
      <ListRow label={s.visibility} sub={s.visibility_sub} value={visibility[me.default_visibility]} onPress={() => setPicking(true)} />
      <ListRow label={s.searchable} sub={s.searchable_sub} toggle={{ value: me.searchable, onChange: (searchable) => put({ searchable }) }} />
      <ListRow label={s.discoverable} sub={s.discoverable_sub} toggle={{ value: me.discoverable, onChange: (discoverable) => put({ discoverable }) }} />
      <ListRow label={s.suggestions} toggle={{ value: me.show_suggestions, onChange: (show_suggestions) => put({ show_suggestions }) }} />
      <ListRow label={t.social.blocked_people} onPress={() => navigation.navigate('People', { kind: 'blocked' })} />
      <AppText variant="body13" color={colors.text.tertiary} style={{ marginTop: spacing.md }}>{s.coach_always}</AppText>
      <BottomSheet visible={picking} onClose={() => setPicking(false)} title={s.visibility} subtitle={s.make_public_title}>
        {(['private', 'public'] as const).map((value) => (
          <ListRow key={value} label={visibility[value]} checked={me.default_visibility === value} onPress={() => { put({ default_visibility: value }); setPicking(false); }} />
        ))}
      </BottomSheet>
    </SettingsPage>
  );
}
