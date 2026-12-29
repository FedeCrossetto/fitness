import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { spacing, useTheme } from '../../theme';
import { AppText } from './AppText';

/** Preguntas que se abren al tocarlas, de a una. */
export function Accordion({ items }: { items: readonly { q: string; a: string }[] }): React.JSX.Element {
  const { colors } = useTheme();
  const [open, setOpen] = useState<number | null>(null);
  return (
    <View>
      {items.map(({ q, a }, i) => (
        <Pressable
          key={q}
          accessibilityRole="button"
          accessibilityState={{ expanded: open === i }}
          onPress={() => setOpen(open === i ? null : i)}
          style={[styles.item, { borderBottomColor: colors.border.default }]}
        >
          <View style={styles.head}>
            <AppText variant="body16" color={colors.text.primary} style={styles.flex}>{q}</AppText>
            <Ionicons name={open === i ? 'chevron-up' : 'chevron-down'} size={18} color={colors.text.tertiary} />
          </View>
          {open === i ? <AppText variant="body14" color={colors.text.secondary}>{a}</AppText> : null}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  item: { paddingVertical: spacing.md, gap: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
