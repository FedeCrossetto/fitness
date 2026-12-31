/**
 * Compresor de los videos de ejercicios. Corre en la compu del entrenador, antes de subir: deja un MP4 de hasta 720p
 * que el celular reproduce sin convertir nada, con la portada aparte. La librería se carga recién al usarlo.
 */

/** Lado corto y largo máximos: lo que se llega a ver en un teléfono. */
const SHORT_SIDE = 720;
const LONG_SIDE = 1280;
const COVER_LONG_SIDE = 480;
const MAX_FPS = 30;
export const MAX_VIDEO_SECONDS = 300;

/** Calidad constante: una toma quieta pesa poco y una movida, lo que necesite para no verse en cuadraditos. */
const PRESETS = {
  hevc: { quantizer: 40, bitrate: 450_000 },
  avc: { quantizer: 33, bitrate: 900_000 },
} as const;
/** Si aun así pesa más que esto (cámara en mano, mucho follaje), va una segunda pasada un poco más chica. */
const HEAVY_BITRATE = 700_000;
const AUDIO_BITRATE = 40_000;

export type CompressorError = 'unsupported' | 'unreadable' | 'too_long' | 'canceled';
export class VideoCompressorError extends Error {
  constructor(readonly reason: CompressorError) { super(reason); }
}

export interface CompressedVideo {
  video: Blob;
  cover: Blob | null;
  seconds: number;
  originalBytes: number;
}

type Mediabunny = typeof import('mediabunny');
let loading: Promise<Mediabunny> | null = null;

function load(): Promise<Mediabunny> {
  loading ??= (async () => {
    const media = await import('mediabunny');
    // Chrome en Windows no trae codificador AAC, el único audio que reproducen todos los teléfonos.
    if (!(await media.canEncodeAudio('aac', { numberOfChannels: 1, sampleRate: 48_000 }))) {
      (await import('@mediabunny/aac-encoder')).registerAacEncoder();
    }
    return media;
  })().catch((error: unknown) => { loading = null; throw error; });
  return loading;
}

const even = (value: number): number => Math.max(2, Math.round(value / 2) * 2);

/** Tamaño final: respeta la forma del video y nunca lo agranda. */
export function fitVideo(width: number, height: number, scale = 1): { width: number; height: number } {
  const ratio = Math.min(1, (SHORT_SIDE * scale) / Math.min(width, height), (LONG_SIDE * scale) / Math.max(width, height));
  return { width: even(width * ratio), height: even(height * ratio) };
}

async function coverFrom(media: Mediabunny, track: import('mediabunny').InputVideoTrack, seconds: number): Promise<Blob | null> {
  const size = fitVideo(track.displayWidth, track.displayHeight);
  const ratio = Math.min(1, COVER_LONG_SIDE / Math.max(size.width, size.height));
  const sink = new media.CanvasSink(track, { width: even(size.width * ratio), height: even(size.height * ratio), fit: 'contain' });
  // Cerca de la mitad ya se ve el movimiento; al principio suele estar acomodándose.
  const frame = await sink.getCanvas(seconds * 0.45);
  if (!frame) return null;
  const { canvas } = frame;
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type: 'image/webp', quality: 0.75 });
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.75));
}

export async function compressVideo(file: File, onProgress: (ratio: number) => void, signal?: AbortSignal): Promise<CompressedVideo> {
  if (typeof VideoEncoder === 'undefined') throw new VideoCompressorError('unsupported');
  const media = await load();
  const input = new media.Input({ source: new media.BlobSource(file), formats: media.ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack().catch(() => null);
    if (!track || !(await track.canDecode())) throw new VideoCompressorError('unreadable');
    const seconds = await track.computeDuration();
    if (seconds > MAX_VIDEO_SECONDS) throw new VideoCompressorError('too_long');

    const run = async (scale: number, from: number): Promise<ArrayBuffer> => {
      const size = fitVideo(track.displayWidth, track.displayHeight, scale);
      const codec = (await media.canEncodeVideo('hevc', { ...size, bitrate: PRESETS.hevc.bitrate })) ? 'hevc' as const : 'avc' as const;
      const fps = (await track.computePacketStats(120)).averagePacketRate;
      const target = new media.BufferTarget();
      const output = new media.Output({ format: new media.Mp4OutputFormat({ fastStart: 'in-memory' }), target });
      const conversion = await media.Conversion.init({
        input,
        output,
        tags: {},
        video: {
          ...size, fit: 'contain', codec, quality: new media.Quality(PRESETS[codec]), keyFrameInterval: 10, forceTranscode: true,
          ...(fps > MAX_FPS + 1 ? { frameRate: MAX_FPS } : {}),
        },
        audio: { codec: 'aac', numberOfChannels: 1, bitrate: AUDIO_BITRATE, forceTranscode: true },
      });
      if (!conversion.utilizedTracks.some((used) => used.isVideoTrack())) throw new VideoCompressorError('unsupported');
      conversion.onProgress = (ratio) => onProgress(from + ratio * (1 - from));
      const cancel = () => { void conversion.cancel(); };
      signal?.addEventListener('abort', cancel, { once: true });
      try {
        if (signal?.aborted) throw new VideoCompressorError('canceled');
        await conversion.execute();
      } catch (error) {
        throw signal?.aborted ? new VideoCompressorError('canceled') : error;
      } finally {
        signal?.removeEventListener('abort', cancel);
      }
      if (!target.buffer) throw new VideoCompressorError('unreadable');
      return target.buffer;
    };

    let buffer = await run(1, 0);
    if ((buffer.byteLength * 8) / seconds > HEAVY_BITRATE) {
      const smaller = await run(0.75, 0.5);
      if (smaller.byteLength < buffer.byteLength) buffer = smaller;
    }
    return { video: new Blob([buffer], { type: 'video/mp4' }), cover: await coverFrom(media, track, seconds), seconds, originalBytes: file.size };
  } finally {
    input.dispose();
  }
}

export function compressorMessage(error: unknown): string {
  const reason = error instanceof VideoCompressorError ? error.reason : null;
  if (reason === 'unsupported') return 'Este navegador no puede comprimir videos. Probá con Chrome o Edge actualizado.';
  if (reason === 'too_long') return `El video dura más de ${MAX_VIDEO_SECONDS / 60} minutos. Recortalo y volvé a intentar.`;
  return 'No pudimos leer este video. Probá con otro archivo (MP4 o MOV).';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  const mb = bytes / (1024 * 1024);
  return `${mb.toLocaleString('es-AR', { maximumFractionDigits: mb < 10 ? 1 : 0 })} MB`;
}
