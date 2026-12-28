import { useEffect, useMemo, useRef } from 'react';
import { buildExercise3dConfig, type Exercise3dModel } from '@reset-fitness/shared';
import { useTranslation } from '@/hooks/useTranslation';

/** Modelo 3D del ejercicio (TalktoFit). Mismo visor que la app: public/exercise-3d.html. */
export function Exercise3DView({ model, title, onError }: { model: Exercise3dModel; title: string; onError: () => void }): React.JSX.Element {
  const { language } = useTranslation();
  const frame = useRef<HTMLIFrameElement>(null);

  const src = useMemo(() => {
    const style = getComputedStyle(document.documentElement);
    const token = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
    const config = buildExercise3dConfig(model, {
      supabaseUrl: import.meta.env.VITE_SUPABASE_URL as string,
      sex: 'male',
      language,
      theme: {
        text: token('--text-primary', '#fff'),
        muted: token('--text-tertiary', '#808084'),
        surface: token('--surface', '#131618'),
        accent: '#C1ED00',
        onAccent: '#0C0C0C',
      },
    });
    return `/exercise-3d.html#${encodeURIComponent(JSON.stringify(config))}`;
  // `model` se arma en cada render del padre; su id alcanza para saber si cambió.
  }, [model.id, language]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source === frame.current?.contentWindow && event.data?.source === 'exercise-3d' && event.data.type === 'error') onError();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onError]);

  return <iframe key={src} ref={frame} src={src} title={title} />;
}
