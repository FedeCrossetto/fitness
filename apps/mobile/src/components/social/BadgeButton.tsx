import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { Ionicons } from '@expo/vector-icons';
import { radius } from '../../theme';
import { AppText, IconButton } from '../common';

/** Botón de ícono con la cantidad sin leer. */
export function BadgeButton({ icon, count, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; count: number; label: string; onPress: () => void }): React.JSX.Element {
  return (
    <View>
      <IconButton icon={icon} onPress={onPress} accessibilityLabel={count > 0 ? `${label} (${count})` : label} />
      {count > 0 ? (
        <View style={styles.badge} pointerEvents="none">
          <AppText variant="body12SemiBold" color="#fff" style={styles.text}>{count > 9 ? '9+' : count}</AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: radius.pill, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E5342A' },
  text: { fontSize: 11, lineHeight: 14 },
});
