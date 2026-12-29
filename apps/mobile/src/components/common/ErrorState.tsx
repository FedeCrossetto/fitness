import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, spacing, useTheme, useThemedStyles } from '../../theme';
import { AppText } from './AppText';
import { Button } from './Button';
import { useTranslation } from '../../stores/i18nStore';

interface ErrorStateProps {
  message: string;
  /** Sin título ni ícono es un error de conexión. */
  title?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  actionLabel?: string;
  onRetry?: () => void;
}

export function ErrorState({ message, title, icon = 'cloud-offline-outline', actionLabel, onRetry }: ErrorStateProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      <View style={styles.iconWrap}>
        <Ionicons name={icon} size={28} color={colors.text.tertiary} />
      </View>
      <AppText variant="body16SemiBold" color={colors.text.primary} align="center">
        {title ?? t.ui.error_title}
      </AppText>
      <AppText variant="body14" color={colors.text.secondary} align="center" style={styles.message}>
        {message}
      </AppText>
      {onRetry ? (
        <View style={styles.retry}>
          <Button label={actionLabel ?? t.ui.retry} variant="secondary" size="md" onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    container: {
      alignItems: 'center',
      paddingVertical: spacing.xxl,
      paddingHorizontal: spacing.xl,
    },
    iconWrap: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: colors.surface.elevated,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.md,
    },
    message: { marginTop: spacing.xxs, maxWidth: 280 },
    retry: { marginTop: spacing.lg },
  });
