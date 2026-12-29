import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import type { Measure } from '../../lib/measures';
import { MEASURE_IMAGES, type TapeMeasure } from '../../theme/measureAssets';
import { WORKED_ZONE_IMAGES, type BodyZoneGender } from '../../theme/workedZoneAssets';

interface MeasureFigureProps {
  /** Medidas que se marcan. Las que no se toman con cinta no marcan nada. */
  marks: readonly Measure[];
  gender: BodyZoneGender;
  height: number;
  /** Solo de frente, sin la espalda. */
  front?: boolean;
}

/** El mismo cuerpo de los entrenamientos, con una franja donde va la cinta. */
export function MeasureFigure({ marks, gender, height, front }: MeasureFigureProps): React.JSX.Element {
  const width = height * 0.8;
  const images = MEASURE_IMAGES[gender];
  return (
    <View style={[styles.box, { height, width: front ? width / 2 : width }]}>
      <Image source={WORKED_ZONE_IMAGES[gender].base} style={[styles.layer, { width, height }]} />
      {marks.filter((mark): mark is TapeMeasure => mark in images).map((mark) => (
        <Image key={mark} source={images[mark]} style={[styles.layer, { width, height }]} transition={150} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'center', overflow: 'hidden' },
  layer: { position: 'absolute', left: 0, top: 0 },
});
