import type { BodyGender } from '../components/progress';
import { useProgressStore } from '../stores/progressStore';
import { useSocialStore } from '../stores/socialStore';

/** Qué cuerpo mostrar: el del sexo cargado en el perfil o, si falta, el de la última medición. */
export function useBodySex(): BodyGender {
  const sex = useSocialStore((s) => s.me?.sex);
  const measured = useProgressStore((s) => s.measurements.find((row) => row.gender)?.gender);
  return (sex === 'male' || sex === 'female' ? sex : measured) ?? 'male';
}
