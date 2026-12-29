import type { ImageSourcePropType } from 'react-native';
import type { Measure } from '../lib/measures';

/** Lo que se mide con cinta: el peso y la composición no tienen un lugar en el cuerpo. */
export type TapeMeasure = Exclude<Measure, 'weight_kg' | 'body_fat_pct' | 'lean_body_mass_kg'>;

/** Dónde va la cinta en cada medida: una capa transparente sobre el `base` de WORKED_ZONE_IMAGES. */
export const MEASURE_IMAGES: Record<'male' | 'female', Record<TapeMeasure, ImageSourcePropType>> = {
  male: {
    neck_cm: require('../../assets/body/measures/male/neck.webp') as ImageSourcePropType,
    shoulder_cm: require('../../assets/body/measures/male/shoulder.webp') as ImageSourcePropType,
    chest_cm: require('../../assets/body/measures/male/chest.webp') as ImageSourcePropType,
    waist_cm: require('../../assets/body/measures/male/waist.webp') as ImageSourcePropType,
    abdomen_cm: require('../../assets/body/measures/male/abdomen.webp') as ImageSourcePropType,
    hips_cm: require('../../assets/body/measures/male/hips.webp') as ImageSourcePropType,
    left_bicep_cm: require('../../assets/body/measures/male/left_bicep.webp') as ImageSourcePropType,
    right_bicep_cm: require('../../assets/body/measures/male/right_bicep.webp') as ImageSourcePropType,
    left_forearm_cm: require('../../assets/body/measures/male/left_forearm.webp') as ImageSourcePropType,
    right_forearm_cm: require('../../assets/body/measures/male/right_forearm.webp') as ImageSourcePropType,
    left_thigh_cm: require('../../assets/body/measures/male/left_thigh.webp') as ImageSourcePropType,
    right_thigh_cm: require('../../assets/body/measures/male/right_thigh.webp') as ImageSourcePropType,
    left_calf_cm: require('../../assets/body/measures/male/left_calf.webp') as ImageSourcePropType,
    right_calf_cm: require('../../assets/body/measures/male/right_calf.webp') as ImageSourcePropType,
  },
  female: {
    neck_cm: require('../../assets/body/measures/female/neck.webp') as ImageSourcePropType,
    shoulder_cm: require('../../assets/body/measures/female/shoulder.webp') as ImageSourcePropType,
    chest_cm: require('../../assets/body/measures/female/chest.webp') as ImageSourcePropType,
    waist_cm: require('../../assets/body/measures/female/waist.webp') as ImageSourcePropType,
    abdomen_cm: require('../../assets/body/measures/female/abdomen.webp') as ImageSourcePropType,
    hips_cm: require('../../assets/body/measures/female/hips.webp') as ImageSourcePropType,
    left_bicep_cm: require('../../assets/body/measures/female/left_bicep.webp') as ImageSourcePropType,
    right_bicep_cm: require('../../assets/body/measures/female/right_bicep.webp') as ImageSourcePropType,
    left_forearm_cm: require('../../assets/body/measures/female/left_forearm.webp') as ImageSourcePropType,
    right_forearm_cm: require('../../assets/body/measures/female/right_forearm.webp') as ImageSourcePropType,
    left_thigh_cm: require('../../assets/body/measures/female/left_thigh.webp') as ImageSourcePropType,
    right_thigh_cm: require('../../assets/body/measures/female/right_thigh.webp') as ImageSourcePropType,
    left_calf_cm: require('../../assets/body/measures/female/left_calf.webp') as ImageSourcePropType,
    right_calf_cm: require('../../assets/body/measures/female/right_calf.webp') as ImageSourcePropType,
  },
};
