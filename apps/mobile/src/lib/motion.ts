import { Accelerometer, type AccelerometerMeasurement } from 'expo-sensors';

/**
 * Avisa cómo se mueve el teléfono, para el agua y su reflejo. Es un adorno:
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
