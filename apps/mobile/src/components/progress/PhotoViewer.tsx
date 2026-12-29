import React from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { layout, spacing } from '../../theme';
import { useTranslation } from '../../stores/i18nStore';
import { AppText, IconButton } from '../common';

interface PhotoViewerProps {
  url: string | undefined;
  title: string;
  subtitle: string;
  onClose: () => void;
  onDelete: () => void;
}

/** Una foto a pantalla completa. */
export function PhotoViewer({ url, title, subtitle, onClose, onDelete }: PhotoViewerProps): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <View style={[styles.root, { paddingTop: insets.top + spacing.xs, paddingBottom: insets.bottom + spacing.md }]}>
        <View style={styles.bar}>
          <IconButton icon="close" onPress={onClose} accessibilityLabel={t.ui.back} />
          <View style={styles.titles}>
            <AppText variant="body16SemiBold" color="#fff" align="center">{title}</AppText>
            <AppText variant="body12" color="rgba(255,255,255,0.7)" align="center">{subtitle}</AppText>
          </View>
          <IconButton icon="trash-outline" onPress={onDelete} accessibilityLabel={t.ui.delete} />
        </View>
        {url ? <Image source={{ uri: url }} style={styles.photo} contentFit="contain" transition={150} /> : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: layout.screenPadding, paddingBottom: spacing.sm },
  titles: { flex: 1 },
  photo: { flex: 1 },
});
