import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { layout, spacing, useTheme } from '../../theme';
import { useTranslation } from '../../stores/i18nStore';
import { AppText } from './AppText';
import { IconButton } from './IconButton';

/** Encabezado de una pantalla interna: volver, título centrado y, si hace falta, una acción. */
export function ScreenHeader({ title, right }: { title: string; right?: React.ReactNode }): React.JSX.Element {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={[styles.row, { paddingTop: insets.top + spacing.xs }]}>
      <View style={styles.side}>
        <IconButton icon="chevron-back" onPress={() => navigation.goBack()} accessibilityLabel={t.ui.back} />
      </View>
      <AppText variant="body17SemiBold" color={colors.text.primary} align="center" numberOfLines={1} style={styles.title}>{title}</AppText>
      <View style={[styles.side, styles.right]}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: layout.screenPadding, paddingBottom: spacing.sm },
  side: { minWidth: layout.minHitTarget, flexDirection: 'row' },
  right: { justifyContent: 'flex-end' },
  title: { flex: 1 },
});
