import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';

const WATER_SOUND = require('../../assets/sounds/water.wav') as number;
const BEEP_SOUND = require('../../assets/sounds/beep.wav') as number;

let audioReady = false;

async function ensureAudio(): Promise<void> {
  if (audioReady) return;
  await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'duckOthers' }).catch(() => undefined);
  audioReady = true;
}

async function createAndPlay(source: number, opts: { rate: number; volume: number }): Promise<void> {
  const player = createAudioPlayer(source);
  player.volume = opts.volume;
  // Sin corrección de tono: bajar la velocidad también agrava el sonido.
  player.shouldCorrectPitch = false;
  player.setPlaybackRate(opts.rate);
  // Liberar cuando termina
  const subscription = player.addListener('playbackStatusUpdate', (status) => {
    if (status.didJustFinish) {
      subscription.remove();
      player.remove();
    }
  });
  player.play();
}

/**
 * Sonido al registrar agua.
 *
 * - `add`: gota corta tipo "plop" en vaso.
 * - `remove`: la misma muestra más grave y suave.
 */
export async function playWaterSound(variant: 'add' | 'remove' = 'add'): Promise<void> {
  try {
    await ensureAudio();

    if (variant === 'remove') {
      await createAndPlay(WATER_SOUND, { rate: 0.72, volume: 0.4 });
      return;
    }

    await createAndPlay(WATER_SOUND, { rate: 1, volume: 0.65 });
  } catch {
    // Sin audio en simulador o permisos denegados — no bloquear la acción.
  }
}

/** Avisos del player de cardio: cuenta regresiva (corto) y cambio de paso (más agudo). */
export async function playStepSound(variant: 'count' | 'change'): Promise<void> {
  try {
    await ensureAudio();
    await createAndPlay(BEEP_SOUND, variant === 'change' ? { rate: 1.5, volume: 1 } : { rate: 1, volume: 0.6 });
  } catch {
    // Sin audio: el aviso háptico alcanza.
  }
}
