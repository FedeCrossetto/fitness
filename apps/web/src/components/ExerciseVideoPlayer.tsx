import { exerciseVideo } from '@reset-fitness/shared';
import { useExerciseVideoUrl } from '@/lib/exerciseFiles';
import { Spinner } from '@/components/ui';

/** Video de un ejercicio: el que subió el entrenador, o el de YouTube si cargó un enlace. */
export function ExerciseVideoPlayer({ videoUrl, poster, title }: { videoUrl: string; poster?: string | null; title: string }): React.JSX.Element | null {
  const video = exerciseVideo(videoUrl);
  const { url, failed } = useExerciseVideoUrl(video?.kind === 'file' ? video.path : null);
  if (!video) return null;
  if (video.kind === 'youtube') {
    return <iframe className="ex-video" src={`https://www.youtube-nocookie.com/embed/${video.id}`} title={title} allow="fullscreen; picture-in-picture" allowFullScreen />;
  }
  const src = video.kind === 'link' ? video.url : url;
  if (failed) return <div className="ex-video ex-video-empty">No pudimos abrir el video.</div>;
  if (!src) return <div className="ex-video ex-video-empty"><Spinner /></div>;
  return <video className="ex-video" src={src} poster={poster ?? undefined} aria-label={title} controls loop playsInline preload="metadata" />;
}
