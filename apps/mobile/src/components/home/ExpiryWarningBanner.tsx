import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { spacing, radius, Colors, useThemedStyles, useTheme } from '../../theme';
import { AppText } from '../common';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { fetchSubscription, isAutoRenewing, isLive } from '../../services/payments';
import { isStaffProfile } from '../../services/clientAccess';
import { notifyPlanExpiringSoon } from '../../services/notifications';

const WARN_DAYS = 7;

function daysUntil(isoDate: string): number {
  const diff = new Date(isoDate).getTime() - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

interface Props {
  onPress: () => void;
}

export function ExpiryWarningBanner({ onPress }: Props): React.JSX.Element | null {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t, i18n } = useTranslation();
  const session = useAuthStore((s) => s.session);
  const profile = useAuthStore((s) => s.profile);
  const userId = session?.user.id;

  const [daysLeft, setDaysLeft] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!userId || isStaffProfile(profile)) return;
      let cancelled = false;
      void (async () => {
        try {
          const sub = await fetchSubscription(userId);
          // Lo que se renueva solo no necesita aviso.
          if (!cancelled && sub?.expires_at && isLive(sub) && !isAutoRenewing(sub)) {
            const d = daysUntil(sub.expires_at);
            const warn = d > 0 && d <= WARN_DAYS;
            setDaysLeft(warn ? d : null);
            if (warn) void notifyPlanExpiringSoon(sub.id, d);
          } else if (!cancelled) {
            setDaysLeft(null);
          }
        } catch {
          if (!cancelled) setDaysLeft(null);
        }
      })();
      return () => { cancelled = true; };
    }, [userId, profile]),
  );

  if (daysLeft === null) return null;

  const sub = daysLeft === 1 ? t.ui.renew_tomorrow : i18n(t.ui.renew_days, { n: daysLeft });

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t.ui.renew_title}. ${sub}`}
      style={styles.wrap}
    >
      <View style={styles.row}>
        <Ionicons name="time-outline" size={18} color={colors.states.warning} />
        <View style={styles.copy}>
          <AppText variant="body13SemiBold" color={colors.states.warning}>
            {t.ui.renew_title}
          </AppText>
          <AppText variant="body12" color={colors.states.warning} style={styles.text}>
            {sub}
          </AppText>
        </View>
        <Ionicons name="chevron-forward" size={14} color={colors.states.warning} />
      </View>
    </Pressable>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    wrap: {
      marginBottom: spacing.md,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.states.warning,
      backgroundColor: (colors.states.warning) + '18',
      padding: spacing.md,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    copy: { flex: 1, gap: 2 },
    text: { lineHeight: 16 },
  });
