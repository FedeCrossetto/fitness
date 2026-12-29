import type { ImageSourcePropType } from 'react-native';
import type { BodyZoneId } from '@reset-fitness/shared';

export type BodyZoneGender = 'male' | 'female';

/**
 * El mismo cuerpo 3D de los ejercicios (frente y espalda, 352×440), ya renderizado:
 * `base` y una capa transparente por zona. Se usa donde un visor 3D sería demasiado
 * (miniaturas de listas) y mientras carga el modelo.
 */
export const WORKED_ZONE_IMAGES: Record<BodyZoneGender, Record<BodyZoneId | 'base', ImageSourcePropType>> = {
  male: {
    base: require('../../assets/body/worked/male/base.webp') as ImageSourcePropType,
    trapecios: require('../../assets/body/worked/male/trapecios.webp') as ImageSourcePropType,
    deltoides: require('../../assets/body/worked/male/deltoides.webp') as ImageSourcePropType,
    pecho: require('../../assets/body/worked/male/pecho.webp') as ImageSourcePropType,
    dorsales: require('../../assets/body/worked/male/dorsales.webp') as ImageSourcePropType,
    biceps: require('../../assets/body/worked/male/biceps.webp') as ImageSourcePropType,
    triceps: require('../../assets/body/worked/male/triceps.webp') as ImageSourcePropType,
    antebrazos: require('../../assets/body/worked/male/antebrazos.webp') as ImageSourcePropType,
    abdominales: require('../../assets/body/worked/male/abdominales.webp') as ImageSourcePropType,
    oblicuos: require('../../assets/body/worked/male/oblicuos.webp') as ImageSourcePropType,
    lumbar: require('../../assets/body/worked/male/lumbar.webp') as ImageSourcePropType,
    cuadriceps: require('../../assets/body/worked/male/cuadriceps.webp') as ImageSourcePropType,
    isquiotibiales: require('../../assets/body/worked/male/isquiotibiales.webp') as ImageSourcePropType,
    gluteos: require('../../assets/body/worked/male/gluteos.webp') as ImageSourcePropType,
    gemelos: require('../../assets/body/worked/male/gemelos.webp') as ImageSourcePropType,
  },
  female: {
    base: require('../../assets/body/worked/female/base.webp') as ImageSourcePropType,
    trapecios: require('../../assets/body/worked/female/trapecios.webp') as ImageSourcePropType,
    deltoides: require('../../assets/body/worked/female/deltoides.webp') as ImageSourcePropType,
    pecho: require('../../assets/body/worked/female/pecho.webp') as ImageSourcePropType,
    dorsales: require('../../assets/body/worked/female/dorsales.webp') as ImageSourcePropType,
    biceps: require('../../assets/body/worked/female/biceps.webp') as ImageSourcePropType,
    triceps: require('../../assets/body/worked/female/triceps.webp') as ImageSourcePropType,
    antebrazos: require('../../assets/body/worked/female/antebrazos.webp') as ImageSourcePropType,
    abdominales: require('../../assets/body/worked/female/abdominales.webp') as ImageSourcePropType,
    oblicuos: require('../../assets/body/worked/female/oblicuos.webp') as ImageSourcePropType,
    lumbar: require('../../assets/body/worked/female/lumbar.webp') as ImageSourcePropType,
    cuadriceps: require('../../assets/body/worked/female/cuadriceps.webp') as ImageSourcePropType,
    isquiotibiales: require('../../assets/body/worked/female/isquiotibiales.webp') as ImageSourcePropType,
    gluteos: require('../../assets/body/worked/female/gluteos.webp') as ImageSourcePropType,
    gemelos: require('../../assets/body/worked/female/gemelos.webp') as ImageSourcePropType,
  },
};
