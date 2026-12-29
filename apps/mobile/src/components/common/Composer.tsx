import React from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardOpen } from '../../hooks/useKeyboardOpen';
import { useTranslation } from '../../stores/i18nStore';
import { Colors, layout, spacing, typography, useTheme, useThemedStyles } from '../../theme';
import { IconButton } from './IconButton';

interface ComposerProps {
  value: string;
  onChangeText: (value: string) => void;
  onSend: () => void;
  placeholder: string;
  maxLength?: number;
  inputRef?: React.Ref<TextInput>;
}

/** Barra para escribir, fija abajo: mensajes y comentarios. */
export function Composer({ value, onChangeText, onSend, placeholder, maxLength = 2000, inputRef }: ComposerProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  // Con el teclado abierto no hay barra del sistema que esquivar.
  const bottom = useKeyboardOpen() ? spacing.xs : Math.max(insets.bottom, spacing.sm);
  const ready = value.trim().length > 0;

  return (
    <View style={[styles.bar, { paddingBottom: bottom }]}>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.text.disabled}
        accessibilityLabel={placeholder}
        maxLength={maxLength}
        multiline
        style={styles.input}
      />
      <IconButton
        icon="arrow-up"
        onPress={() => { if (ready) onSend(); }}
        accessibilityLabel={t.messages.send}
        color={ready ? colors.primary.onText : colors.text.tertiary}
        backgroundColor={ready ? colors.primary.default : colors.surface.elevated}
      />
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs, paddingHorizontal: layout.screenPadding, paddingTop: spacing.xs, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border.default },
  input: { flex: 1, minWidth: 0, minHeight: 44, maxHeight: 120, borderRadius: 22, paddingHorizontal: spacing.md, paddingVertical: 11, backgroundColor: colors.surface.elevated, color: colors.text.primary, fontFamily: typography.body16.fontFamily, fontSize: 16 },
});
