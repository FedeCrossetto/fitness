import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import MapView, { type Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { placeNames } from '../../services/places';
import { useTranslation } from '../../stores/i18nStore';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { AppText, IconButton, ListRow } from '../common';
import type { MapPickerProps } from './MapPicker';

export const HAS_MAP: boolean = true;

/** Sin ubicación se arranca con el país entero a la vista. */
const COUNTRY: Region = { latitude: -38.4, longitude: -63.6, latitudeDelta: 32, longitudeDelta: 32 };
const PIN = 40;

/** Se mueve el mapa por debajo del pin y se elige con qué nombre se guarda ese lugar. */
export function MapPicker(props: MapPickerProps): React.JSX.Element {
  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={props.onClose}>
      {props.visible ? <Content {...props} /> : null}
    </Modal>
  );
}

function Content({ start, onClose, onPick }: MapPickerProps): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const { t } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const [region, setRegion] = useState<Region>(start ? { latitude: start.latitude, longitude: start.longitude, latitudeDelta: 0.06, longitudeDelta: 0.06 } : COUNTRY);
  const [names, setNames] = useState<string[] | null>(null);
  const [initial] = useState(region);

  const { latitude, longitude } = region;
  useEffect(() => {
    let live = true;
    // Apple limita los pedidos seguidos: se pregunta cuando el mapa quedó quieto.
    const timer = setTimeout(() => {
      void placeNames({ latitude, longitude }).then((found) => { if (live) setNames(found); });
    }, 350);
    return () => { live = false; clearTimeout(timer); };
  }, [latitude, longitude]);

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.xs }]}>
        <IconButton icon="close" onPress={onClose} accessibilityLabel={t.ui.close} />
        <AppText variant="body17SemiBold" color={colors.text.primary} align="center" style={styles.grow}>{t.training.place_map}</AppText>
        <View style={styles.side} />
      </View>
      <View style={styles.grow}>
        <MapView
          style={StyleSheet.absoluteFill}
          initialRegion={initial}
          showsUserLocation={start !== null}
          userInterfaceStyle={isDark ? 'dark' : 'light'}
          rotateEnabled={false}
          pitchEnabled={false}
          onRegionChangeComplete={(next) => {
            // El mapa avisa también sin haberse movido.
            if (Math.abs(next.latitude - latitude) + Math.abs(next.longitude - longitude) < 1e-5) return;
            setNames(null);
            setRegion(next);
          }}
        />
        <View style={styles.pinBox} pointerEvents="none">
          <Ionicons name="location" size={PIN} color={colors.primary.default} style={styles.pin} />
        </View>
      </View>
      <View style={[styles.panel, { paddingBottom: insets.bottom + spacing.sm }]}>
        {names === null ? <ActivityIndicator color={colors.text.secondary} style={styles.message} /> : null}
        {names?.length === 0 ? <AppText variant="body14" color={colors.text.secondary} align="center" style={styles.message}>{t.training.place_map_empty}</AppText> : null}
        {names?.map((name) => <ListRow key={name} icon="location-outline" label={name} onPress={() => onPick(name)} />)}
      </View>
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: layout.screenPadding, paddingBottom: spacing.xs },
  side: { width: layout.minHitTarget },
  grow: { flex: 1 },
  pinBox: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  // La punta del pin, y no su centro, marca el lugar.
  pin: { marginBottom: PIN },
  panel: { minHeight: 150, paddingHorizontal: layout.screenPadding, paddingTop: spacing.sm, backgroundColor: colors.surface.base, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  message: { paddingVertical: spacing.lg },
});
