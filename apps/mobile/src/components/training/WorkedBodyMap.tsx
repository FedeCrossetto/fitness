import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { collectWorkedZones, zoneIntensities, type WorkedZoneEntry, type WorkoutSessionDetail } from '@reset-fitness/shared';
import { Colors, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { WORKED_ZONE_IMAGES, type BodyZoneGender } from '../../theme/workedZoneAssets';
import { setCount } from '../../lib/number';
import { useTranslation } from '../../stores/i18nStore';
import { AppText, Card } from '../common';
import { BodyZones3DView } from './Exercise3DView';

/** El cuerpo de los ejercicios (frente y espalda) con las zonas pintadas, como imagen. */
export function WorkedBodyFigure({ zones, gender }: { zones: WorkedZoneEntry[]; gender: BodyZoneGender }): React.JSX.Element {
  const images = WORKED_ZONE_IMAGES[gender];
  const strength = zoneIntensities(zones);
  return (
    <View style={figureStyles.fill}>
      <Image source={images.base} style={figureStyles.layer} contentFit="contain" />
      {zones.map((zone) => (
        <Image key={zone.id} source={images[zone.id]} style={[figureStyles.layer, { opacity: strength[zone.id] }]} contentFit="contain" />
      ))}
    </View>
  );
}

interface WorkedBodyMapProps {
  sessionDetail?: WorkoutSessionDetail | null;
  /** En lugar de una sesión, las zonas ya sumadas. */
  zones?: WorkedZoneEntry[];
  gender?: BodyZoneGender;
  /** mini: solo la figura, llena el contenedor del padre. plain: modelo y zonas, sin tarjeta ni título. */
  variant?: 'card' | 'mini' | 'plain';
  onTouch?: (touching: boolean) => void;
}

export function WorkedBodyMap({ sessionDetail, zones: given, gender = 'male', variant = 'card', onTouch }: WorkedBodyMapProps): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const [failed, setFailed] = useState(false);
  const zones = useMemo(() => given ?? collectWorkedZones(sessionDetail), [given, sessionDetail]);

  if (variant === 'mini') return <WorkedBodyFigure zones={zones} gender={gender} />;
  if (zones.length === 0) return null;

  const figure = <WorkedBodyFigure zones={zones} gender={gender} />;
  const content = (
    <>
      {failed ? (
        <View style={styles.model}>{figure}</View>
      ) : (
        <BodyZones3DView zones={zones} sex={gender} onError={() => setFailed(true)} style={styles.model} placeholder={figure} onTouch={onTouch} />
      )}
      <View style={styles.chips}>
        {zones.map((zone) => (
          <View key={zone.id} style={styles.chip}>
            <AppText variant="body12SemiBold" color={colors.text.primary}>{t.training.body_zones[zone.id]}</AppText>
            <AppText variant="body12" color={colors.text.tertiary}>{setCount(zone.completedSets)}</AppText>
          </View>
        ))}
      </View>
    </>
  );
  if (variant === 'plain') return <View>{content}</View>;
  return (
    <Card style={styles.card}>
      <AppText variant="caps12" color={colors.text.tertiary} style={styles.label}>
        {t.training.worked_zones_title}
      </AppText>
      {content}
    </Card>
  );
}

const figureStyles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  layer: { ...StyleSheet.absoluteFill },
});

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    card: { marginTop: spacing.md },
    label: { marginBottom: spacing.sm },
    model: { height: 340, marginBottom: spacing.sm },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xxs,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      backgroundColor: colors.surface.elevated,
      borderRadius: radius.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xxs,
    },
  });
