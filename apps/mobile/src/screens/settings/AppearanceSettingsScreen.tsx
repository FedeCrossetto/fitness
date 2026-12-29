import React from 'react';
import { LANGUAGES } from '@reset-fitness/shared';
import { useTheme } from '../../theme';
import { ListLabel, ListRow } from '../../components/common';
import { useTranslation } from '../../stores/i18nStore';
import { SettingsPage } from './SettingsPage';

export function AppearanceSettingsScreen(): React.JSX.Element {
  const { mode, setMode } = useTheme();
  const { t, language, setLanguage } = useTranslation();
  return (
    <SettingsPage title={t.settings.appearance}>
      <ListLabel>{t.profile.theme}</ListLabel>
      {([['dark', t.profile.theme_dark], ['light', t.profile.theme_light], ['system', t.profile.theme_system]] as const).map(([value, label]) => (
        <ListRow key={value} label={label} checked={mode === value} onPress={() => setMode(value)} />
      ))}
      <ListLabel>{t.profile.language}</ListLabel>
      {LANGUAGES.map((item) => <ListRow key={item.code} label={item.label} checked={language === item.code} onPress={() => setLanguage(item.code)} />)}
    </SettingsPage>
  );
}
