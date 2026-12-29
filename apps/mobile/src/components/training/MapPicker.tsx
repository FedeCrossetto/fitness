import type { Point } from '../../services/places';

export interface MapPickerProps {
  visible: boolean;
  start: Point | null;
  onClose: () => void;
  onPick: (name: string) => void;
}

/** En Android el mapa necesita una clave de Google Maps que todavía no hay. El de iPhone está en MapPicker.ios.tsx. */
export const HAS_MAP: boolean = false;

export function MapPicker(_: MapPickerProps): null {
  return null;
}
