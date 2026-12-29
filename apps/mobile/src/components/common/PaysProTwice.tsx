import React, { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { spacing, useTheme } from '../../theme';
import { APPLE_SUBSCRIPTIONS_URL } from '../../services/applePro';
import { paysProTwice } from '../../services/payments';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { AppText } from './AppText';
import { Button } from './Button';
import { Card } from './Card';

/** Aviso para quien pasó a un plan con entrenador y Apple le sigue cobrando Pro: la app no puede cancelarlo. */
export function PaysProTwice(): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const userId = useAuthStore((s) => s.session?.user.id);
  const [twice, setTwice] = useState(false);
  useEffect(() => {
    if (userId) void paysProTwice(userId).then(setTwice, () => undefined);
  }, [userId]);

  if (!twice) return null;
  return (
    <Card style={{ gap: spacing.md, marginTop: spacing.md, alignSelf: 'stretch' }}>
      <AppText variant="body14" color={colors.text.primary}>{t.plans.apple.twice}</AppText>
      <Button label={t.plans.apple.manage} variant="secondary" onPress={() => void Linking.openURL(APPLE_SUBSCRIPTIONS_URL)} fullWidth />
    </Card>
  );
}
