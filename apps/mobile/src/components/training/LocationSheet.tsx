import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { matchesSearch } from '@reset-fitness/shared';
import { useAppActive } from '../../hooks/useAppActive';
import { decimal } from '../../lib/number';
import { allowLocation, findNearbyPlaces, hasLocationPermission, searchPlaces, type NearbyPlaces, type Place } from '../../services/places';
import { useTranslation } from '../../stores/i18nStore';
import { spacing, useTheme } from '../../theme';
import { AppText, BottomSheet, Button, Input, ListRow } from '../common';
import { HAS_MAP, MapPicker } from './MapPicker';

type State = { status: 'loading' | 'denied' | 'error' } | { status: 'ready'; places: NearbyPlaces };

interface LocationSheetProps {
  visible: boolean;
  value: string | null;
  onClose: () => void;
  onChange: (name: string | null) => void;
}

/** Dónde se entrenó: gimnasios y localidades cercanas, un punto del mapa o lo que se escriba. */
export function LocationSheet({ visible, value, onClose, onChange }: LocationSheetProps): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const { height } = useWindowDimensions();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Place[]>([]);
  const [map, setMap] = useState(false);
  const text = query.trim();
  const places = state.status === 'ready' ? state.places : null;
  const here = places?.here ?? null;

  const busy = useRef(false);
  const load = useCallback(() => {
    if (busy.current) return;
    busy.current = true;
    void findNearbyPlaces().then((result) => {
      busy.current = false;
      setState(result.ok ? { status: 'ready', places: result.places } : { status: result.reason === 'denied' ? 'denied' : 'error' });
    });
  }, []);
  const reload = (): void => { setState({ status: 'loading' }); load(); };

  // Con el permiso ya dado se busca de antemano: abrir la lista es instantáneo.
  useEffect(() => { void hasLocationPermission().then((granted) => { if (granted) load(); }); }, [load]);
  // La primera vez, el permiso se pide al abrir.
  useEffect(() => { if (visible && state.status === 'loading') load(); }, [visible, state.status, load]);
  // De vuelta de Ajustes con la ubicación habilitada.
  useAppActive(() => { if (state.status === 'denied') void hasLocationPermission().then((granted) => { if (granted) reload(); }); });

  useEffect(() => {
    if (!here || text.length < 3) return;
    let live = true;
    const timer = setTimeout(() => { void searchPlaces(text, here).then((list) => { if (live) setFound(list ?? []); }); }, 350);
    return () => { live = false; clearTimeout(timer); };
  }, [text, here]);

  const pick = (name: string | null): void => {
    onChange(name);
    setQuery('');
    setMap(false);
    onClose();
  };
  const heading = (label: string): React.JSX.Element => <AppText variant="body13" color={colors.text.tertiary} style={styles.heading}>{label}</AppText>;
  const gymRow = (place: Place): React.JSX.Element => (
    <ListRow
      key={place.id}
      icon="barbell-outline"
      label={place.name}
      sub={[`${decimal(place.distanceKm, 1)} km`, place.detail].filter(Boolean).join(' · ')}
      onPress={() => pick(place.name)}
    />
  );

  const nearby = places?.gyms.filter((gym) => matchesSearch(text, gym.name)) ?? [];
  const others = text.length < 3 ? [] : found.filter((place) => !nearby.some((gym) => gym.name === place.name));
  const gyms = [...nearby, ...others];
  const towns = places?.towns.filter((town) => matchesSearch(text, town)) ?? [];

  return (
    <BottomSheet visible={visible} onClose={onClose} title={t.training.place}>
      <Input icon="search-outline" value={query} onChangeText={setQuery} placeholder={t.training.place_search} autoCorrect={false} containerStyle={styles.search} />
      <ScrollView style={{ height: height * 0.5, flexShrink: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {text ? <ListRow icon="add" label={i18n(t.training.place_use, { name: text })} onPress={() => pick(text)} /> : (
          <>
            {HAS_MAP ? <ListRow icon="map-outline" label={t.training.place_map} onPress={() => setMap(true)} /> : null}
            {value ? <ListRow icon="close" label={t.training.place_remove} onPress={() => pick(null)} /> : null}
          </>
        )}
        {state.status === 'loading' ? <ActivityIndicator color={colors.text.secondary} style={styles.message} /> : null}
        {state.status === 'denied' ? (
          <View style={styles.message}>
            <AppText variant="body14" color={colors.text.secondary} align="center">{t.training.place_denied}</AppText>
            <Button label={t.training.place_allow} icon="location-outline" onPress={() => void allowLocation().then((ok) => { if (ok) reload(); })} />
          </View>
        ) : null}
        {state.status === 'error' ? (
          <View style={styles.message}>
            <AppText variant="body14" color={colors.text.secondary} align="center">{t.training.place_error}</AppText>
            <Button label={t.ui.retry} variant="secondary" onPress={reload} />
          </View>
        ) : null}
        {/* Sin escribir nada, primero dónde está la persona; buscando, primero los gimnasios. */}
        {!text && towns.length > 0 ? <ListRow icon="location-outline" label={towns[0]!} onPress={() => pick(towns[0]!)} /> : null}
        {gyms.length > 0 ? heading(t.training.place_gyms) : null}
        {gyms.map(gymRow)}
        {towns.length > (text ? 0 : 1) ? heading(t.training.place_towns) : null}
        {towns.slice(text ? 0 : 1).map((town) => <ListRow key={town} icon="location-outline" label={town} onPress={() => pick(town)} />)}
        {places && !text && gyms.length === 0 ? <AppText variant="body14" color={colors.text.secondary} align="center" style={styles.message}>{t.training.place_no_gyms}</AppText> : null}
        {text ? null : <ListRow icon="home-outline" label={t.training.place_home} onPress={() => pick(t.training.place_home)} />}
      </ScrollView>
      <MapPicker visible={map} start={here} onClose={() => setMap(false)} onPick={pick} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  search: { marginBottom: spacing.xs },
  heading: { marginTop: spacing.md, marginBottom: spacing.xxs },
  message: { paddingVertical: spacing.lg, gap: spacing.md },
});
