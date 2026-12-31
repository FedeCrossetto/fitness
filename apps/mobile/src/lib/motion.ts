import { Accelerometer, type AccelerometerMeasurement } from 'expo-sensors';

/**
 * Avisa cómo se mueve el teléfono, para el agua, su reflejo y la llama de la racha. Es un adorno:
 * si no hay sensor, la pantalla funciona igual y quieta. Devuelve cómo dejar de escuchar.
 */
export function watchMotion(intervalMs: number, onMove: (motion: AccelerometerMeasurement) => void): () => void {
  try {
    Accelerometer.setUpdateInterval(intervalMs);
    const subscription = Accelerometer.addListener(onMove);
    return () => subscription.remove();
  } catch {
    return () => {};
  }
}

/** Por debajo de esto (en g) es el pulso de la mano: no cuenta como movimiento. */
const STILL = 0.03;

/**
 * Convierte lo que mide el sensor en sacudidas de -1 a 1, sin la gravedad: con el teléfono
 * quieto da 0 en cualquier posición. Guarda la última posición, así que va uno por pantalla.
 */
export function shakeMeter(): (motion: { x: number; y: number }) => { x: number; y: number } {
  let rest: { x: number; y: number } | null = null;
  const force = (value: number) => (Math.abs(value) < STILL ? 0 : Math.max(-1, Math.min(1, (value - Math.sign(value) * STILL) * 3)));
  return ({ x, y }) => {
    rest = rest ? { x: rest.x + (x - rest.x) * 0.15, y: rest.y + (y - rest.y) * 0.15 } : { x, y };
    return { x: force(x - rest.x), y: force(y - rest.y) };
  };
}
