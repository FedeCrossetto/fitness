import React, { useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { spacing, useTheme } from '../../theme';
import { AppText, ListRow } from '../../components/common';
import { exportData } from '../../services/exportData';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useUiStore } from '../../stores/uiStore';
import { SettingsPage } from './SettingsPage';

export function ExportDataScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const s = t.settings;
  const userId = useAuthStore((state) => state.session?.user.id);
  const [busy, setBusy] = useState(false);
  const run = async (kind: 'workouts' | 'measures') => {
    if (!userId || busy) return;
    setBusy(true);
    const result = await exportData(kind, userId);
    setBusy(false);
    if (result !== 'ok') useUiStore.getState().showToast(result === 'empty' ? 'info' : 'error', { empty: s.export_empty, rebuild: s.export_rebuild, error: s.export_error }[result]);
  };
  return (
    <SettingsPage title={s.export}>
      <AppText variant="body14" color={colors.text.secondary} style={{ marginBottom: spacing.sm }}>{s.export_msg}</AppText>
      <ListRow icon="barbell-outline" label={s.export_workouts} onPress={() => void run('workouts')} />
      <ListRow icon="body-outline" label={s.export_measures} onPress={() => void run('measures')} />
      {busy ? <ActivityIndicator color={colors.primary.default} style={{ marginTop: spacing.lg }} /> : null}
    </SettingsPage>
  );
}
