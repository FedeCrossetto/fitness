import React from 'react';
import { Image } from 'expo-image';

export type AwardKind = 'trophy' | 'medal' | 'flame';

/**
 * Los premios son un modelo 3D: la imagen de frente y una planilla de 64 cuadros (8 × 8)
 * con el giro. `turn` es cuántos grados cubre la planilla: la copa y la medalla son iguales
 * de los dos lados, así que con media vuelta alcanza.
 */
export const AWARDS: Record<AwardKind, { still: number; locked: number; spin: number; turn: number }> = {
  trophy: { still: require('../../../assets/awards/trophy.webp') as number, locked: require('../../../assets/awards/trophy_locked.webp') as number, spin: require('../../../assets/awards/trophy_spin.webp') as number, turn: 180 },
  medal: { still: require('../../../assets/awards/medal.webp') as number, locked: require('../../../assets/awards/medal_locked.webp') as number, spin: require('../../../assets/awards/medal_spin.webp') as number, turn: 180 },
  flame: { still: require('../../../assets/awards/flame.webp') as number, locked: require('../../../assets/awards/flame_locked.webp') as number, spin: require('../../../assets/awards/flame_spin.webp') as number, turn: 360 },
};

/** Los logros guardan un ícono: los que no tienen premio propio usan la medalla. */
export function awardKind(icon: string): AwardKind {
  return icon in AWARDS ? (icon as AwardKind) : 'medal';
}

interface TrophyBadgeProps {
  size?: number;
  kind?: AwardKind;
  /** De grafito cuando todavía no se ganó. */
  locked?: boolean;
}

/** Trofeo, medalla o llama, quieto. Para que gire, `SpinningAward`. */
export function TrophyBadge({ size = 64, kind = 'trophy', locked = false }: TrophyBadgeProps): React.JSX.Element {
  return <Image source={locked ? AWARDS[kind].locked : AWARDS[kind].still} style={{ width: size, height: size }} contentFit="contain" accessible={false} />;
}
