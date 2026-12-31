import { useEffect, useRef, useState } from 'react';
import { equipmentTag, searchText } from '@reset-fitness/shared';
import type { ExerciseRow } from '@reset-fitness/shared/types/database';
import { supabase } from '@/lib/supabase';
import { removeExerciseFiles, uploadExerciseVideo } from '@/lib/exerciseFiles';
import { compressVideo, compressorMessage, formatBytes } from '@/lib/videoCompressor';
import { nameFromFile } from '@/components/ExerciseEditorModal';

type Item = { file: File; name: string; status: 'waiting' | 'compressing' | 'uploading' | 'done' | 'skipped' | 'failed'; progress: number; note?: string };

/** Varios videos de una: cada archivo crea un ejercicio con su nombre. Los datos se completan después. */
export function ExerciseBulkUploadModal({ files, trainerId, existing, onCreated, onClose }: {
  files: File[];
  trainerId: string;
  existing: ExerciseRow[];
  onCreated: (row: ExerciseRow) => void;
  onClose: () => void;
}): React.JSX.Element {
  const [items, setItems] = useState<Item[]>(() => {
    const names = new Set(existing.map((row) => searchText(row.name)));
    return files.map((file) => {
      const name = nameFromFile(file);
      const repeated = names.has(searchText(name));
      names.add(searchText(name));
      return { file, name, progress: 0, status: repeated ? 'skipped' : 'waiting', note: repeated ? 'Ya tenés uno con ese nombre' : undefined };
    });
  });
  const created = useRef(onCreated);
  useEffect(() => { created.current = onCreated; });

  useEffect(() => {
    const controller = new AbortController();
    const patch = (index: number, change: Partial<Item>) => setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...change } : item)));
    void (async () => {
      // De a uno: comprimir ya usa toda la placa de video.
      for (const [index, item] of items.entries()) {
        if (item.status !== 'waiting') continue;
        if (controller.signal.aborted) return;
        try {
          patch(index, { status: 'compressing' });
          const result = await compressVideo(item.file, (progress) => patch(index, { progress }), controller.signal);
          patch(index, { status: 'uploading', progress: 1 });
          const uploaded = await uploadExerciseVideo(trainerId, result);
          const { data, error } = await supabase.from('exercises')
            .insert({ name: item.name, exercise_type: 'fuerza', equipment: [equipmentTag('none')], trainer_id: trainerId, ...uploaded }).select().single();
          if (error) { await removeExerciseFiles(uploaded); throw error; }
          created.current(data as ExerciseRow);
          patch(index, { status: 'done', note: `${formatBytes(result.originalBytes)} → ${formatBytes(result.video.size)}` });
        } catch (error) {
          if (controller.signal.aborted) return;
          patch(index, { status: 'failed', note: error && typeof error === 'object' && 'message' in error && 'statusCode' in error ? 'No se pudo subir. Probá de nuevo.' : compressorMessage(error) });
        }
      }
    })();
    return () => controller.abort();
    // La lista se arma una sola vez, al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pending = items.filter((item) => item.status === 'waiting' || item.status === 'compressing' || item.status === 'uploading').length;
  const done = items.filter((item) => item.status === 'done').length;

  return (
    <div className="invite-qr-backdrop">
      <div className="ex-bulk" role="dialog" aria-modal="true" aria-label="Subir videos">
        <div className="exdetail-rhead"><h3>{pending ? `Subiendo ${done + 1} de ${items.length}` : `${done} ${done === 1 ? 'ejercicio creado' : 'ejercicios creados'}`}</h3></div>
        <ul className="ex-bulk-list">
          {items.map((item, index) => (
            <li key={index} className={item.status}>
              <span className="ex-bulk-name">{item.name}</span>
              <span className="ex-bulk-note">
                {item.note ?? { waiting: 'En espera', compressing: `Comprimiendo ${Math.round(item.progress * 100)}%`, uploading: 'Subiendo…', done: 'Listo', skipped: '', failed: '' }[item.status]}
              </span>
              {item.status === 'compressing' && <span className="ex-progress"><i style={{ width: `${item.progress * 100}%` }} /></span>}
            </li>
          ))}
        </ul>
        <div className="ex-editor-foot">
          <span className="muted" style={{ flex: 1, fontSize: 13 }}>{pending ? 'No cierres esta pestaña hasta que termine.' : 'Tocá cada uno para completar músculos e instrucciones.'}</span>
          <button type="button" className={`btn ${pending ? 'secondary' : 'primary'}`} onClick={onClose}>{pending ? 'Detener' : 'Listo'}</button>
        </div>
      </div>
    </div>
  );
}
