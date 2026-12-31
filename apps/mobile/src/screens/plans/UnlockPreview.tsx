import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { AppText } from '../../components/common';
import type { PlansReason } from '../../types/navigation';
import { plan } from './planParts';

const BODY = require('../../../assets/body/male.png') as number;
const RING = 76;
const BARS = [0.3, 0.42, 0.38, 0.55, 0.7, 0.92];

/** Una muestra chiquita de lo que se quiso usar y es de Pro. */
export function UnlockPreview({ reason }: { reason?: PlansReason }): React.JSX.Element {
  return <View style={styles.tile}>{preview(reason)}</View>;
}

function preview(reason?: PlansReason): React.JSX.Element {
  if (reason === 'nutrition') {
    const r = (RING - 9) / 2;
    const around = 2 * Math.PI * r;
    return (
      <View style={styles.ring}>
        <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
          <Circle cx={RING / 2} cy={RING / 2} r={r} stroke={plan.line} strokeWidth={9} fill="none" />
          <Circle cx={RING / 2} cy={RING / 2} r={r} stroke={plan.lime} strokeWidth={9} strokeLinecap="round" fill="none" strokeDasharray={`${around * 0.7} ${around}`} transform={`rotate(-90 ${RING / 2} ${RING / 2})`} />
        </Svg>
        <AppText style={styles.number} color={plan.text}>1480</AppText>
        <AppText variant="body12" color={plan.soft}>kcal</AppText>
      </View>
    );
  }
  if (reason === 'routines' || reason === 'copy') {
    return (
      <View style={styles.rows}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.row}>
            <Ionicons name="barbell" size={13} color={plan.lime} />
            <View style={[styles.line, { width: `${[58, 44, 52][i]}%` }]} />
          </View>
        ))}
        <View style={[styles.row, styles.rowNew]}><Ionicons name={reason === 'copy' ? 'bookmark' : 'add'} size={16} color={plan.background} /></View>
      </View>
    );
  }
  if (reason === 'measurements') {
    return (
      <>
        <Image source={BODY} style={styles.body} contentFit="contain" />
        {[34, 58, 76].map((top, i) => <View key={top} style={[styles.tape, { top, width: [48, 36, 42][i] }]} />)}
      </>
    );
  }
  if (reason === 'photos') {
    return (
      <View style={styles.photos}>
        {[0, 1].map((i) => (
          <View key={i} style={[styles.photo, i === 1 && styles.photoNow]}>
            <Image source={BODY} style={styles.photoBody} contentFit="contain" />
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={styles.bars}>
      {BARS.map((part, i) => <View key={i} style={[styles.bar, { height: `${part * 100}%` }, i === BARS.length - 1 && styles.barNow]} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { width: 112, height: 132, borderRadius: 28, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#141512' },
  ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  number: { fontFamily: plan.display, fontSize: 17, lineHeight: 20 },
  rows: { alignSelf: 'stretch', gap: 6, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 22, borderRadius: 8, paddingHorizontal: 7, backgroundColor: 'rgba(255,255,255,0.09)' },
  rowNew: { justifyContent: 'center', backgroundColor: plan.lime },
  line: { height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.35)' },
  body: { width: 150, height: 250, position: 'absolute', top: -6 },
  tape: { position: 'absolute', height: 3, borderRadius: 2, backgroundColor: plan.lime },
  photos: { flexDirection: 'row', gap: 6 },
  photo: { width: 42, height: 84, borderRadius: 12, overflow: 'hidden', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.12)' },
  photoNow: { borderWidth: 2, borderColor: plan.lime },
  photoBody: { width: 34, height: 80, marginTop: 2 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 72 },
  bar: { width: 9, borderRadius: 5, backgroundColor: 'rgba(193,237,0,0.35)' },
  barNow: { backgroundColor: plan.lime },
});
