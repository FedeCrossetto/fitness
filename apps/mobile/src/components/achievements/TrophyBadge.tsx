import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Defs, RadialGradient, LinearGradient, Stop, Circle, Ellipse } from 'react-native-svg';
import { useTheme } from '../../theme';

interface TrophyBadgeProps {
  size?: number;
  /** Ícono central (Ionicons). Por defecto: copa de trofeo. */
  icon?: keyof typeof Ionicons.glyphMap;
  /** Insignia gris/apagada cuando todavía no se ganó. */
  locked?: boolean;
}

/**
 * Insignia gema facetada — reemplaza el ícono plano de trofeo por un badge
 * con gradiente dorado/lima, brillo especular y aro biselado, para que un
 * "trofeo" se distinga a simple vista de un "logro" genérico.
 */
export function TrophyBadge({ size = 64, icon = 'trophy', locked = false }: TrophyBadgeProps): React.JSX.Element {
  const { colors } = useTheme();
  const r = size / 2;
  const uid = React.useId().replace(/[:]/g, '_');

  const goldA = locked ? colors.text.disabled : '#FFE27A';
  const goldB = locked ? colors.surface.elevated : colors.primary.default;
  const goldC = locked ? colors.surface.elevated : colors.primary.dark;

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFillObject}>
        <Defs>
          <RadialGradient id={`face_${uid}`} cx="38%" cy="30%" r="75%">
            <Stop offset="0%" stopColor={goldA} stopOpacity={1} />
            <Stop offset="55%" stopColor={goldB} stopOpacity={1} />
            <Stop offset="100%" stopColor={goldC} stopOpacity={1} />
          </RadialGradient>
          <LinearGradient id={`shine_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#fff" stopOpacity={locked ? 0.08 : 0.55} />
            <Stop offset="100%" stopColor="#fff" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        {/* Faceta principal */}
        <Circle cx={r} cy={r} r={r - 1.5} fill={`url(#face_${uid})`} />
        {/* Aro biselado */}
        <Circle
          cx={r}
          cy={r}
          r={r - 1.5}
          fill="none"
          stroke={locked ? colors.border.default : '#FFF3C4'}
          strokeOpacity={locked ? 0.6 : 0.85}
          strokeWidth={1.5}
        />
        <Circle cx={r} cy={r} r={r - 6} fill="none" stroke="#000" strokeOpacity={0.08} strokeWidth={size * 0.09} />
        {/* Brillo especular */}
        <Ellipse cx={size * 0.34} cy={size * 0.28} rx={size * 0.22} ry={size * 0.14} fill={`url(#shine_${uid})`} />
      </Svg>
      <View style={styles.iconWrap} pointerEvents="none">
        <Ionicons
          name={icon}
          size={size * 0.46}
          color={locked ? colors.text.tertiary : '#3B2A00'}
          style={locked ? undefined : styles.iconShadow}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  iconWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconShadow: {
    textShadowColor: 'rgba(255,255,255,0.5)',
    textShadowRadius: 2,
    textShadowOffset: { width: 0, height: 1 },
  },
});
