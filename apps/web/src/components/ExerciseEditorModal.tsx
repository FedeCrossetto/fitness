import { useEffect, useRef, useState } from 'react';
import { EQUIPMENT_KINDS, EQUIPMENT_LABELS, MUSCLE_FILTERS, equipmentKind, equipmentTag, exerciseVideo, youtubeThumbnail } from '@reset-fitness/shared';
import type { EquipmentKind } from '@reset-fitness/shared';
import type { ExerciseRow } from '@reset-fitness/shared/types/database';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/useToast';
import { removeExerciseFiles, uploadExerciseVideo } from '@/lib/exerciseFiles';
import { compressVideo, compressorMessage, formatBytes, VideoCompressorError } from '@/lib/videoCompressor';
import type { CompressedVideo } from '@/lib/videoCompressor';
import { ExerciseVideoPlayer } from '@/components/ExerciseVideoPlayer';
import { ConfirmDialog } from '@/components/ui';
import { ArrowUpIcon, TrashIcon } from '@/components/icons';

const TYPES = [
  { value: 'fuerza', label: 'Fuerza' },
  { value: 'cardio', label: 'Cardio' },
  { value: 'movilidad', label: 'Movilidad' },
];

/** Lo que se muestra en el lugar del video: lo que ya tenía, uno recién comprimido o nada. */
type VideoState =
  | { kind: 'none' }
  | { kind: 'saved'; url: string }
  | { kind: 'working'; name: string; progress: number }
  | { kind: 'ready'; result: CompressedVideo; preview: string };

export function ExerciseEditorModal({ exercise, trainerId, onClose, onSaved, onDeleted }: {
  exercise: ExerciseRow | null;
  trainerId: string;
  onClose: () => void;
  onSaved: (row: ExerciseRow) => void;
  onDeleted: (id: string) => void;
}): React.JSX.Element {
  const { showToast } = useToast();
  const [name, setName] = useState(exercise?.name ?? '');
  const [type, setType] = useState(exercise?.exercise_type && TYPES.some((t) => t.value === exercise.exercise_type) ? exercise.exercise_type : 'fuerza');
  const [equipment, setEquipment] = useState<EquipmentKind>(exercise ? equipmentKind(exercise.equipment, exercise.name) : 'none');
  const [muscle, setMuscle] = useState(exercise?.target_muscles?.[0] ?? '');
  const [secondary, setSecondary] = useState<string[]>(exercise?.secondary_muscles ?? []);
  const [steps, setSteps] = useState((exercise?.instructions ?? []).join('\n'));
  const savedVideo = exercise?.video_url ?? null;
  const [video, setVideo] = useState<VideoState>(savedVideo ? { kind: 'saved', url: savedVideo } : { kind: 'none' });
  const [link, setLink] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<'delete' | 'discard' | null>(null);
  const [touched, setTouched] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const previewUrl = video.kind === 'ready' ? video.preview : null;

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const pickVideo = async (file: File | undefined) => {
    if (!file || saving) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const previous = video.kind === 'working' ? { kind: 'none' as const } : video;
    setTouched(true);
    setLink('');
    setVideo({ kind: 'working', name: file.name, progress: 0 });
    if (!name.trim()) setName(nameFromFile(file));
    try {
      const result = await compressVideo(file, (progress) => {
        if (abortRef.current === controller) setVideo({ kind: 'working', name: file.name, progress });
      }, controller.signal);
      if (abortRef.current !== controller) return;
      setVideo({ kind: 'ready', result, preview: URL.createObjectURL(result.video) });
    } catch (error) {
      if (abortRef.current !== controller) return;
      setVideo(previous.kind === 'ready' ? { kind: 'none' } : previous);
      if (!(error instanceof VideoCompressorError && error.reason === 'canceled')) showToast('error', compressorMessage(error));
    }
  };

  const removeVideo = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setTouched(true);
    setVideo({ kind: 'none' });
  };

  const linked = exerciseVideo(link);
  const badLink = link.trim() !== '' && (!linked || linked.kind === 'file');
  const canSave = !!name.trim() && video.kind !== 'working' && !badLink && !saving;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    let uploaded: { video_url: string; image_url: string | null } | null = null;
    try {
      let files = { video_url: exercise?.video_url ?? null, image_url: exercise?.image_url ?? null };
      if (video.kind === 'ready') {
        uploaded = await uploadExerciseVideo(trainerId, video.result);
        files = uploaded;
      } else if (video.kind === 'none') {
        files = { video_url: linked?.kind === 'file' ? null : linked?.url ?? null, image_url: linked?.kind === 'youtube' ? youtubeThumbnail(linked.id) : null };
      }
      const values = {
        name: name.trim().replace(/\s+/g, ' '),
        exercise_type: type,
        equipment: [equipmentTag(equipment)],
        target_muscles: muscle ? [muscle] : [],
        secondary_muscles: secondary.filter((m) => m !== muscle),
        instructions: steps.split('\n').map((step) => step.trim()).filter(Boolean),
        ...files,
      };
      const { data, error } = exercise
        ? await supabase.from('exercises').update(values).eq('id', exercise.id).select().single()
        : await supabase.from('exercises').insert({ ...values, trainer_id: trainerId }).select().single();
      if (error) throw error;
      if (exercise && files.video_url !== exercise.video_url) void removeExerciseFiles(exercise);
      showToast('success', exercise ? 'Cambios guardados.' : 'Ejercicio creado.');
      onSaved(data as ExerciseRow);
    } catch {
      if (uploaded) void removeExerciseFiles(uploaded);
      setSaving(false);
      showToast('error', 'No pudimos guardar el ejercicio. Probá de nuevo.');
    }
  };

  const remove = async () => {
    setConfirm(null);
    if (!exercise) return;
    setSaving(true);
    const { error } = await supabase.from('exercises').delete().eq('id', exercise.id);
    if (error) {
      setSaving(false);
      showToast('error', error.code === '23503' ? 'Está en una rutina. Sacalo de ahí antes de eliminarlo.' : 'No pudimos eliminar el ejercicio.');
      return;
    }
    void removeExerciseFiles(exercise);
    showToast('success', 'Ejercicio eliminado.');
    onDeleted(exercise.id);
  };

  const close = () => {
    if (saving) return;
    if (touched) setConfirm('discard'); else onClose();
  };
  const change = <T,>(setter: (value: T) => void) => (value: T) => { setTouched(true); setter(value); };

  return (
    <div className="invite-qr-backdrop" onClick={close}>
      <div className="ex-editor" role="dialog" aria-modal="true" aria-label={exercise ? 'Editar ejercicio' : 'Nuevo ejercicio'} onClick={(e) => e.stopPropagation()}>
        <div className="exdetail-rhead">
          <h3>{exercise ? 'Editar ejercicio' : 'Nuevo ejercicio'}</h3>
          <button type="button" className="exdetail-close-x" onClick={close} aria-label="Cerrar">✕</button>
        </div>

        <div className="ex-editor-body">
          <div className="ex-editor-video">
            <span className="field-label">Video</span>
            {video.kind === 'none' && (
              <button
                type="button"
                className={`ex-drop${dragOver ? ' over' : ''}`}
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => { e.preventDefault(); setDragOver(false); void pickVideo(e.dataTransfer.files[0]); }}
              >
                <span className="ex-drop-icon"><ArrowUpIcon size={18} /></span>
                <span className="ex-drop-title">Subí tu video</span>
                <span className="ex-drop-sub">Arrastralo acá o elegilo de tu compu. Lo comprimimos para que cargue rápido en el celular.</span>
              </button>
            )}
            {video.kind === 'working' && (
              <div className="ex-drop working">
                <span className="ex-drop-title">Comprimiendo {Math.round(video.progress * 100)}%</span>
                <span className="ex-drop-sub">{video.name}</span>
                <span className="ex-progress" role="progressbar" aria-valuenow={Math.round(video.progress * 100)}><i style={{ width: `${video.progress * 100}%` }} /></span>
                <button type="button" className="link-blue" onClick={removeVideo}>Cancelar</button>
              </div>
            )}
            {video.kind === 'saved' && <ExerciseVideoPlayer videoUrl={video.url} poster={exercise?.image_url} title={name} />}
            {video.kind === 'ready' && (
              <>
                <video className="ex-video" src={video.preview} controls loop playsInline />
                <p className="ex-editor-note">{formatBytes(video.result.originalBytes)} → <strong>{formatBytes(video.result.video.size)}</strong></p>
              </>
            )}
            {(video.kind === 'saved' || video.kind === 'ready') && (
              <div className="ex-editor-video-actions">
                <button type="button" className="btn secondary sm" onClick={() => fileRef.current?.click()}>Cambiar video</button>
                <button type="button" className="btn ghost sm" onClick={removeVideo}>Quitar</button>
              </div>
            )}
            {video.kind === 'none' && (
              <label className="ex-editor-link">
                <span className="muted">O pegá un enlace de YouTube</span>
                <input className="hevy-input" value={link} onChange={(e) => change(setLink)(e.target.value)} placeholder="https://youtu.be/…" aria-invalid={badLink} />
                {badLink && <span className="ex-editor-error">Ese enlace no parece válido.</span>}
              </label>
            )}
            <input ref={fileRef} type="file" accept="video/*,.mov,.mkv" hidden onChange={(e) => { void pickVideo(e.target.files?.[0]); e.target.value = ''; }} />
          </div>

          <div className="ex-editor-fields">
            <label>
              <span className="field-label">Nombre</span>
              <input className="hevy-input" value={name} onChange={(e) => change(setName)(e.target.value)} placeholder="Ej: Sentadilla búlgara" maxLength={120} autoFocus={!exercise} />
            </label>
            <div className="ex-editor-row">
              <label>
                <span className="field-label">Músculo</span>
                <select className="hevy-input" value={muscle} onChange={(e) => change(setMuscle)(e.target.value)}>
                  <option value="">Sin elegir</option>
                  {MUSCLE_FILTERS.map((m) => <option key={m.value} value={m.value}>{m.es}</option>)}
                </select>
              </label>
              <label>
                <span className="field-label">Equipo</span>
                <select className="hevy-input" value={equipment} onChange={(e) => change(setEquipment)(e.target.value as EquipmentKind)}>
                  {EQUIPMENT_KINDS.map((kind) => <option key={kind} value={kind}>{EQUIPMENT_LABELS[kind].es}</option>)}
                </select>
              </label>
              <label>
                <span className="field-label">Tipo</span>
                <select className="hevy-input" value={type} onChange={(e) => change(setType)(e.target.value)}>
                  {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </label>
            </div>
            <div>
              <span className="field-label">Músculos secundarios</span>
              <div className="ex-chips">
                {MUSCLE_FILTERS.filter((m) => m.value !== muscle).map((m) => {
                  const on = secondary.includes(m.value);
                  return (
                    <button key={m.value} type="button" className={`ex-chip${on ? ' on' : ''}`} aria-pressed={on} onClick={() => change(setSecondary)(on ? secondary.filter((v) => v !== m.value) : [...secondary, m.value])}>{m.es}</button>
                  );
                })}
              </div>
            </div>
            <label>
              <span className="field-label">Instrucciones</span>
              <textarea className="hevy-input" rows={5} value={steps} onChange={(e) => change(setSteps)(e.target.value)} placeholder={'Un paso por renglón.\nEj: Apoyá el pie de atrás en el banco.'} />
            </label>
          </div>
        </div>

        <div className="ex-editor-foot">
          {exercise && <button type="button" className="btn ghost" disabled={saving} onClick={() => setConfirm('delete')}><TrashIcon size={15} /> Eliminar</button>}
          <span style={{ flex: 1 }} />
          <button type="button" className="btn secondary" disabled={saving} onClick={close}>Cancelar</button>
          <button type="button" className="btn primary" disabled={!canSave} onClick={() => void save()}>{saving ? 'Guardando…' : exercise ? 'Guardar' : 'Crear ejercicio'}</button>
        </div>
      </div>

      <div onClick={(e) => e.stopPropagation()}>
        <ConfirmDialog open={confirm === 'delete'} danger title="Eliminar ejercicio" message={`Se elimina "${exercise?.name}" con su video. No se puede deshacer.`} confirmLabel="Eliminar" cancelLabel="Cancelar" onConfirm={() => void remove()} onCancel={() => setConfirm(null)} />
        <ConfirmDialog open={confirm === 'discard'} danger title="¿Descartar los cambios?" message="Lo que cambiaste no se va a guardar." confirmLabel="Descartar" cancelLabel="Seguir editando" onConfirm={onClose} onCancel={() => setConfirm(null)} />
      </div>
    </div>
  );
}

/** "sentadilla_bulgara 2.MOV" → "Sentadilla bulgara 2" */
export function nameFromFile(file: File): string {
  const base = file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return base.charAt(0).toUpperCase() + base.slice(1);
}
