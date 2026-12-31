import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  SET_TYPES, SET_TYPE_COLORS, SET_TYPE_LABELS, cardioEstimatedMinutes, createDefaultCardioPlan, parseCardioPlan, setBadges, type CardioPlan, type SetType, EQUIPMENT_KINDS, EQUIPMENT_LABELS, MUSCLE_FILTERS, equipmentKind, matchesSearch,
} from '@reset-fitness/shared';
import type { ExerciseRow, Json, TrainingDayRow, TrainingPhaseRow, WorkoutExerciseRow, WorkoutRow, WorkoutSet } from '@reset-fitness/shared/types/database';
import { supabase } from '@/lib/supabase';
import { Spinner } from '@/components/ui';
import { DumbbellIcon, PlusIcon, TrendingUpIcon, GripIcon } from '@/components/icons';
import { ExerciseDetailModal } from '@/components/ExerciseDetailModal';
import { CardMenu } from '@/components/CardMenu';
import { CardioEditor, CardioSummaryPanel } from '@/components/CardioEditor';
import { startSortableDrag } from '@/lib/sortableDrag';
import { createDragGhost } from '@/lib/dragGhost';
import { useTranslation } from '@/hooks/useTranslation';
import { useToast } from '@/hooks/useToast';
import { fetchExerciseCatalog } from '@/lib/exerciseCatalog';
import { localizedExercise } from '@/lib/exerciseI18n';

const REST_OPTIONS: [number, string][] = [
  [0, 'Off'], [30, '00:30'], [45, '00:45'], [60, '01:00'], [90, '01:30'],
  [120, '02:00'], [180, '03:00'], [240, '04:00'], [300, '05:00'],
];

// RPE objetivo — mismos valores que Hevy (6 a 10 en pasos de 0.5).
const RPE_OPTIONS = [6, 7, 7.5, 8, 8.5, 9, 9.5, 10];

type CatalogExercise = Pick<ExerciseRow, 'id' | 'name' | 'image_url' | 'target_muscles' | 'equipment' | 'metadata'> & { trainer_id?: string | null };
type WorkoutExerciseWithExercise = WorkoutExerciseRow & { exercise: CatalogExercise | null };
type DayWithWorkout = TrainingDayRow & {
  workout: (WorkoutRow & { exercises: WorkoutExerciseWithExercise[] }) | null;
  phase: Pick<TrainingPhaseRow, 'id' | 'program_key'> | null;
};

/** Editor de rutina de pantalla completa — título/nota + tabla de sets/reps/kg
 * por ejercicio a la izquierda, picker de ejercicios a la derecha. Look & feel:
 * app.hevycoach.com/routines/:id. */
export function RoutineEditorPage(): React.JSX.Element {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();
  const { language } = useTranslation();
  const [day, setDay] = useState<DayWithWorkout | null>(null);
  const [programId, setProgramId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [cardioPlan, setCardioPlan] = useState<CardioPlan | null>(null);
  const [cardioSave, setCardioSave] = useState<'saved' | 'saving' | 'error'>('saved');
  // Último plan sin guardar + su timer (el guardado se agrupa mientras edita).
  const pendingCardio = useRef<{ workoutId: string; plan: CardioPlan } | null>(null);
  const cardioTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [detailExercise, setDetailExercise] = useState<ExerciseRow | null>(null);
  const [draggedExIndex, setDraggedExIndex] = useState<number | null>(null);
  // Índice donde se insertaría el ejercicio arrastrado desde el picker —
  // pinta una card fantasma (hueco) en ese lugar de la lista mientras se arrastra.
  const [pickerDropIndex, setPickerDropIndex] = useState<number | null>(null);
  // Ejercicio recién agregado: enfocamos su primer campo de Reps.
  const [focusRepsWeId, setFocusRepsWeId] = useState<string | null>(null);
  // Ejercicio para el que se está eligiendo con quién armar la superserie.
  const [supersetPickerFor, setSupersetPickerFor] = useState<WorkoutExerciseWithExercise | null>(null);
  // Ejercicio para el que se está eligiendo con quién armar el circuito (intervalos).
  const [circuitPickerFor, setCircuitPickerFor] = useState<WorkoutExerciseWithExercise | null>(null);

  const openDetail = async (exerciseId: string) => {
    const { data } = await supabase.from('exercises').select('*').eq('id', exerciseId).maybeSingle();
    if (data) setDetailExercise(data as ExerciseRow);
  };

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const { data, error: dErr } = await supabase
        .from('training_days')
        .select('*, workout:workouts(*, exercises:workout_exercises(sort_order, *, exercise:exercises(id, name, image_url, target_muscles, equipment, metadata))), phase:training_phases(id, program_key)')
        .eq('id', id)
        .maybeSingle();
      if (dErr) throw dErr;
      if (!data) { setError('Rutina no encontrada.'); setLoading(false); return; }
      const row = data as unknown as DayWithWorkout;
      setDay(row);
      setTitleDraft(row.title);
      setNotesDraft(row.workout?.notes ?? '');
      if (row.workout?.format === 'cardio') setCardioPlan(parseCardioPlan(row.workout.cardio_plan) ?? createDefaultCardioPlan());
      if (row.phase?.program_key) {
        const { data: programRow } = await supabase.from('programs').select('id').eq('program_key', row.phase.program_key).maybeSingle();
        setProgramId((programRow as { id: string } | null)?.id ?? null);
      }
      setError(null);
    } catch {
      setError('No pudimos cargar la rutina.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const saveTitle = async (title: string) => {
    if (!day || !title.trim() || title === day.title) return;
    await supabase.from('training_days').update({ title: title.trim() }).eq('id', day.id);
    // La app del alumno muestra el título del workout: tienen que ir juntos.
    if (day.workout) await supabase.from('workouts').update({ title: title.trim() }).eq('id', day.workout.id);
    setDay((prev) => (prev ? { ...prev, title: title.trim() } : prev));
  };

  const saveNotes = async (notes: string) => {
    const value = notes.trim() || null;
    if (!day?.workout || value === (day.workout.notes ?? null)) return;
    const { error: nErr } = await supabase.from('workouts').update({ notes: value }).eq('id', day.workout.id);
    if (nErr) { showToast('error', 'No pudimos guardar las indicaciones.'); return; }
    setDay((prev) => (prev?.workout ? { ...prev, workout: { ...prev.workout, notes: value } } : prev));
  };

  const flushCardio = useCallback(async () => {
    if (cardioTimer.current) { clearTimeout(cardioTimer.current); cardioTimer.current = null; }
    const pending = pendingCardio.current;
    if (!pending) return;
    pendingCardio.current = null;
    const { error: cErr } = await supabase.from('workouts').update({
      cardio_plan: pending.plan as unknown as Json,
      duration_min: cardioEstimatedMinutes(pending.plan),
    }).eq('id', pending.workoutId);
    if (cErr) {
      // Queda pendiente (salvo que ya haya un cambio más nuevo esperando).
      pendingCardio.current ??= pending;
      setCardioSave('error');
    } else if (!pendingCardio.current) setCardioSave('saved');
  }, []);

  const changeCardio = (plan: CardioPlan) => {
    if (!day?.workout) return;
    setCardioPlan(plan);
    setCardioSave('saving');
    pendingCardio.current = { workoutId: day.workout.id, plan };
    if (cardioTimer.current) clearTimeout(cardioTimer.current);
    cardioTimer.current = setTimeout(() => void flushCardio(), 600);
  };

  // Al salir de la pantalla se guarda lo que falte; al cerrar la pestaña, se avisa.
  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => { if (pendingCardio.current) e.preventDefault(); };
    window.addEventListener('beforeunload', onUnload);
    return () => { window.removeEventListener('beforeunload', onUnload); void flushCardio(); };
  }, [flushCardio]);

  const addExercise = async (exercise: CatalogExercise, insertAt?: number): Promise<string | null> => {
    if (!day?.workout) return null;
    const items = currentOrder();
    const at = insertAt === undefined ? items.length : Math.max(0, Math.min(insertAt, items.length));
    // Corremos el sort_order de los que quedan después del punto de inserción.
    const toShift = items.slice(at);
    if (toShift.length > 0) {
      await Promise.all(toShift.map((it, i) => supabase.from('workout_exercises').update({ sort_order: at + 1 + i }).eq('id', it.id)));
    }
    // Reps vacías a propósito: el coach las completa (el foco cae en Reps al
    // agregar) — si quedan vacías, la card muestra un warning no bloqueante.
    // En intervalos, cada ejercicio arranca con una duración por defecto.
    const { data: inserted } = await supabase.from('workout_exercises').insert({
      workout_id: day.workout.id,
      exercise_id: exercise.id,
      sort_order: at,
      sets: 3,
      reps: '',
      duration_seconds: day.workout.format === 'interval' ? 30 : null,
    }).select('id').single();
    await load();
    return (inserted as { id: string } | null)?.id ?? null;
  };

  // Agrega una card de descanso al final (intervalos). Se puede reordenar con
  // las flechas del menú y editarle el tiempo con un click.
  const addRest = async () => {
    if (!day?.workout) return;
    const at = currentOrder().length;
    await supabase.from('workout_exercises').insert({
      workout_id: day.workout.id,
      sort_order: at,
      kind: 'rest',
      duration_seconds: 30,
      sets: 3,
      reps: '',
    });
    await load();
  };

  const saveExercise = async (weId: string, patch: Partial<Pick<WorkoutExerciseRow, 'sets' | 'reps' | 'rest_seconds' | 'weight_kg' | 'sets_detail' | 'notes' | 'duration_seconds' | 'circuit_rounds'>>) => {
    await supabase.from('workout_exercises').update(patch).eq('id', weId);
    // Reflejo local para no perder los cambios al reordenar/re-render.
    setDay((prev) => (prev?.workout ? { ...prev, workout: { ...prev.workout, exercises: prev.workout.exercises.map((x) => (x.id === weId ? { ...x, ...patch } : x)) } } : prev));
  };

  const removeExercise = async (weId: string) => {
    await supabase.from('workout_exercises').delete().eq('id', weId);
    await load();
  };

  // Persiste el grupo de superserie en varios ejercicios a la vez. Si la
  // columna todavía no existe (migración sin aplicar), avisamos sin romper.
  const setSupersetGroup = async (ids: string[], group: string | null): Promise<boolean> => {
    const { error } = await supabase.from('workout_exercises').update({ superset_group: group }).in('id', ids);
    if (error) {
      showToast('error', 'No pudimos agrupar la superserie. Falta aplicar la migración de la base (npx supabase db push).');
      return false;
    }
    return true;
  };

  // "Agregar a superserie": el coach elige con qué otro ejercicio de la rutina
  // armar la superserie (modal). Al elegirlo, los agrupamos y los dejamos
  // contiguos (el elegido pasa a ir justo debajo del actual).
  const linkSuperset = async (curId: string, targetId: string) => {
    const items = currentOrder();
    const cur = items.find((i) => i.id === curId);
    const target = items.find((i) => i.id === targetId);
    if (!cur || !target) return;
    const group = target.superset_group ?? cur.superset_group ?? crypto.randomUUID();
    if (!(await setSupersetGroup([cur.id, target.id], group))) return;
    // Reordenar: sacamos el elegido y lo reinsertamos justo después del actual.
    const rest = items.filter((i) => i.id !== target.id);
    const curIdx = rest.findIndex((i) => i.id === cur.id);
    rest.splice(curIdx + 1, 0, target);
    await persistExerciseOrder(rest.map((i) => i.id));
    await load();
  };

  // Persiste el orden en dos fases para no violar el índice único
  // (workout_id, sort_order): primero mandamos todas las filas a un rango
  // temporal alto (sin colisiones), después a su posición final 0..n-1.
  const persistExerciseOrder = async (orderedIds: string[]) => {
    await Promise.all(orderedIds.map((id, idx) => supabase.from('workout_exercises').update({ sort_order: 1_000_000 + idx }).eq('id', id)));
    await Promise.all(orderedIds.map((id, idx) => supabase.from('workout_exercises').update({ sort_order: idx }).eq('id', id)));
  };

  // "Quitar de superserie": saca al ejercicio del grupo; si el grupo queda con
  // un solo miembro, lo disolvemos (una superserie de 1 no tiene sentido).
  const removeFromSuperset = async (index: number) => {
    const items = currentOrder();
    const cur = items[index];
    if (!cur?.superset_group) return;
    const group = cur.superset_group;
    if (!(await setSupersetGroup([cur.id], null))) return;
    const remaining = items.filter((it) => it.id !== cur.id && it.superset_group === group);
    if (remaining.length === 1) await setSupersetGroup([remaining[0].id], null);
    await load();
  };

  // ── Circuitos (intervalos) ────────────────────────────────────────────────
  const DEFAULT_CIRCUIT_ROUNDS = 3;

  const setCircuit = async (ids: string[], group: string | null, rounds: number | null): Promise<boolean> => {
    const { error } = await supabase.from('workout_exercises').update({ circuit_group: group, circuit_rounds: rounds }).in('id', ids);
    if (error) {
      showToast('error', 'No pudimos armar el circuito. Falta aplicar la migración de la base (npx supabase db push).');
      return false;
    }
    return true;
  };

  // "Agregar a circuito": el coach elige con qué otro ejercicio armar el
  // circuito; los agrupamos y los dejamos contiguos.
  const linkCircuit = async (curId: string, targetId: string) => {
    const items = currentOrder();
    const cur = items.find((i) => i.id === curId);
    const target = items.find((i) => i.id === targetId);
    if (!cur || !target) return;
    const group = target.circuit_group ?? cur.circuit_group ?? crypto.randomUUID();
    const rounds = target.circuit_rounds ?? cur.circuit_rounds ?? DEFAULT_CIRCUIT_ROUNDS;
    if (!(await setCircuit([cur.id, target.id], group, rounds))) return;
    const rest = items.filter((i) => i.id !== target.id);
    const curIdx = rest.findIndex((i) => i.id === cur.id);
    rest.splice(curIdx + 1, 0, target);
    await persistExerciseOrder(rest.map((i) => i.id));
    await load();
  };

  // Cambia la cantidad de rondas de todos los miembros de un circuito.
  const setCircuitRounds = async (group: string, rounds: number) => {
    const ids = currentOrder().filter((it) => it.circuit_group === group).map((it) => it.id);
    if (ids.length === 0) return;
    if (await setCircuit(ids, group, Math.max(1, rounds))) await load();
  };

  // "Ungroup": disuelve el circuito entero (todos sus miembros).
  const ungroupCircuit = async (group: string) => {
    const ids = currentOrder().filter((it) => it.circuit_group === group).map((it) => it.id);
    if (ids.length === 0) return;
    if (await setCircuit(ids, null, null)) await load();
  };

  const currentOrder = () => [...(day?.workout?.exercises ?? [])].sort((a, b) => a.sort_order - b.sort_order);

  // Reordena SOLO el estado local (vista en vivo mientras se arrastra).
  const reorderExercisesLocal = (from: number, to: number) => {
    setDay((prev) => {
      if (!prev?.workout) return prev;
      const items = [...prev.workout.exercises].sort((a, b) => a.sort_order - b.sort_order);
      if (to < 0 || to >= items.length || from === to) return prev;
      const [removed] = items.splice(from, 1);
      items.splice(to, 0, removed);
      return { ...prev, workout: { ...prev.workout, exercises: items.map((it, idx) => ({ ...it, sort_order: idx })) } };
    });
  };

  // Persiste el orden actual (al soltar el drag).
  const commitExerciseOrder = async () => {
    await persistExerciseOrder(currentOrder().map((it) => it.id));
  };

  // Reorden con flechas ↑/↓ (accesible): computa y persiste el array directo.
  const moveExercise = (from: number, to: number) => {
    const items = currentOrder();
    if (to < 0 || to >= items.length || from === to) return;
    const [removed] = items.splice(from, 1);
    items.splice(to, 0, removed);
    setDay((prev) => (prev?.workout ? { ...prev, workout: { ...prev.workout, exercises: items.map((it, idx) => ({ ...it, sort_order: idx })) } } : prev));
    void persistExerciseOrder(items.map((it) => it.id));
  };

  if (loading) return <div style={{ display: 'flex', justifyContent: 'center', padding: 64 }}><Spinner size={28} /></div>;
  if (error || !day) {
    return (
      <div>
        <Link to="/programs" className="back-link">← Volver a programas</Link>
        <div className="empty-state"><div className="t">{error ?? 'Rutina no encontrada'}</div></div>
      </div>
    );
  }

  const exercises = [...(day.workout?.exercises ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  const isInterval = day.workout?.format === 'interval';
  const isCardio = day.workout?.format === 'cardio' && cardioPlan !== null;
  // Candidatos para armar un circuito: los ejercicios (no descansos) de la rutina.
  const circuitCandidates = exercises.filter((e) => e.kind !== 'rest');

  const backTo = programId ? `/programs/${programId}?etapa=${day.phase?.id ?? ''}` : '/programs';

  return (
    <div>
      <div className="prog-editor-head">
        <Link to={backTo} className="prog-editor-back" aria-label="Volver al programa">←</Link>
        <h1 className="prog-editor-title">Editar rutina</h1>
        <span className="prog-editor-back" style={{ cursor: 'default', color: 'var(--hevy-blue)', borderColor: 'var(--hevy-blue-soft)' }} aria-hidden>
          <TrendingUpIcon size={18} />
        </span>
      </div>

      <div className="prog-editor-grid prog-editor-grid--wide">
        <div data-routine-drop className="routine-drop-col">
          <div className="field-label">Título de la rutina</div>
          <input
            className="hevy-input"
            style={{ marginBottom: 20 }}
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={() => void saveTitle(titleDraft)}
          />
          <label className="field-label" htmlFor="routine-notes" style={{ display: 'block' }}>Indicaciones para el alumno (opcional)</label>
          <textarea
            id="routine-notes"
            className="hevy-input"
            style={{ marginBottom: 20, minHeight: 64 }}
            rows={2}
            placeholder={isCardio ? 'Ej. Ritmo conversado; las cuestas fuertes pero controladas.' : "Ej. Calentamiento 6': bici suave + movilidad. Dejá 2-3 reps en reserva."}
            value={notesDraft}
            onChange={(e) => setNotesDraft(e.target.value)}
            onBlur={() => void saveNotes(notesDraft)}
          />

          {isCardio ? (
            <CardioEditor plan={cardioPlan} onChange={changeCardio} />
          ) : exercises.length === 0 && pickerDropIndex === null ? (
            <div className="prog-drop">Todavía no agregaste ejercicios.<br /><span style={{ fontSize: 13 }}>Elegí uno del panel de la derecha{isInterval ? '.' : ' o arrastralo acá.'}</span></div>
          ) : isInterval ? (
            <IntervalItemsList
              items={exercises}
              onSave={(id, patch) => void saveExercise(id, patch)}
              onRemove={(id) => void removeExercise(id)}
              onMoveUp={(index) => void moveExercise(index, index - 1)}
              onMoveDown={(index) => void moveExercise(index, index + 1)}
              onOpenDetail={(exId) => void openDetail(exId)}
              onAddToCircuit={(we) => setCircuitPickerFor(we)}
              onSetCircuitRounds={(group, rounds) => void setCircuitRounds(group, rounds)}
              onUngroupCircuit={(group) => void ungroupCircuit(group)}
            />
          ) : (
            <>
              {pickerDropIndex === 0 && <div className="rex-card rex-card-placeholder" aria-hidden />}
              {exercises.map((we, index) => {
                // Superserie: sólo cuenta como agrupado si el vecino ADYACENTE
                // comparte el mismo grupo (así el color/acento es contiguo).
                const g = we.superset_group;
                const withPrev = !!g && exercises[index - 1]?.superset_group === g;
                const withNext = !!g && exercises[index + 1]?.superset_group === g;
                return (
                <Fragment key={we.id}>
                  <ExerciseCard
                    we={we}
                    index={index}
                    dragging={draggedExIndex === index}
                    supersetActive={withPrev || withNext}
                    supersetWithPrev={withPrev}
                    canSuperset={exercises.length > 1}
                    onSave={(patch) => void saveExercise(we.id, patch)}
                    onRemove={() => void removeExercise(we.id)}
                    onMoveUp={() => void moveExercise(index, index - 1)}
                    onMoveDown={() => void moveExercise(index, index + 1)}
                    onAddToSuperset={() => setSupersetPickerFor(we)}
                    onRemoveFromSuperset={() => void removeFromSuperset(index)}
                    onOpenDetail={() => we.exercise && void openDetail(we.exercise.id)}
                    focusReps={we.id === focusRepsWeId}
                    onRepsFocused={() => setFocusRepsWeId(null)}
                    onDragStart={(e) => startSortableDrag({
                      event: e, index, cardSelector: '.rex-card', dataAttr: 'exIndex',
                      move: reorderExercisesLocal, commit: () => void commitExerciseOrder(),
                      setDragIndex: setDraggedExIndex,
                    })}
                  />
                  {pickerDropIndex === index + 1 && <div className="rex-card rex-card-placeholder" aria-hidden />}
                </Fragment>
                );
              })}
            </>
          )}

          {isInterval && (
            <button type="button" className="rex-add-rest" onClick={() => void addRest()}>
              + Agregar descanso
            </button>
          )}
        </div>

        {isCardio ? <CardioSummaryPanel plan={cardioPlan} saveState={cardioSave} /> : <ExercisePickerPanel
          onPick={(ex, insertAt) => { void addExercise(ex, insertAt).then((newId) => { if (newId) setFocusRepsWeId(newId); }); }}
          onDetail={(id) => void openDetail(id)}
          onDragOverIndex={setPickerDropIndex}
        />}
      </div>

      {detailExercise && (
        <ExerciseDetailModal exercise={detailExercise} onClose={() => setDetailExercise(null)} />
      )}

      {supersetPickerFor && (
        <ExerciseListPickerModal
          title="Agregar a superserie"
          currentName={supersetPickerFor.exercise ? localizedExercise(supersetPickerFor.exercise, language).name : 'Ejercicio'}
          candidates={exercises.filter((e) => e.id !== supersetPickerFor.id && e.kind !== 'rest')}
          onPick={(targetId) => {
            const curId = supersetPickerFor.id;
            setSupersetPickerFor(null);
            void linkSuperset(curId, targetId);
          }}
          onClose={() => setSupersetPickerFor(null)}
        />
      )}

      {circuitPickerFor && (
        <ExerciseListPickerModal
          title="Agregar a circuito"
          currentName={circuitPickerFor.exercise ? localizedExercise(circuitPickerFor.exercise, language).name : 'Ejercicio'}
          candidates={circuitCandidates.filter((e) => e.id !== circuitPickerFor.id)}
          onPick={(targetId) => {
            const curId = circuitPickerFor.id;
            setCircuitPickerFor(null);
            void linkCircuit(curId, targetId);
          }}
          onClose={() => setCircuitPickerFor(null)}
        />
      )}
    </div>
  );
}

/** Modal para elegir con qué ejercicio de la rutina combinar (superserie o
 * circuito). Lista los ejercicios candidatos con thumbnail y músculo. */
function ExerciseListPickerModal({
  title,
  currentName,
  candidates,
  onPick,
  onClose,
}: {
  title: string;
  currentName: string;
  candidates: WorkoutExerciseWithExercise[];
  onPick: (targetId: string) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { language } = useTranslation();
  return (
    <div className="pay-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="pay-modal card" onClick={(e) => e.stopPropagation()}>
        <h2 className="payments-panel-title">{title}</h2>
        <p className="payments-panel-sub" style={{ marginBottom: 18 }}>
          Elegí con qué ejercicio combinar <strong>{currentName}</strong>. Los dos van a quedar juntos en la rutina.
        </p>
        {candidates.length === 0 ? (
          <p className="muted" style={{ margin: '8px 0 18px' }}>No hay otros ejercicios en la rutina todavía.</p>
        ) : (
          <div style={{ maxHeight: 360, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
            {candidates.map((c) => {
              const loc = c.exercise ? localizedExercise(c.exercise, language) : null;
              return (
                <button key={c.id} type="button" className="picker-row" style={{ cursor: 'pointer' }} onClick={() => onPick(c.id)}>
                  <div
                    className="ex-thumb ex-thumb-icon"
                    aria-hidden
                    style={c.exercise?.image_url ? { backgroundImage: `url(${c.exercise.image_url})` } : undefined}
                  >
                    {c.exercise?.image_url ? null : <DumbbellIcon size={14} />}
                  </div>
                  <div className="ex-info">
                    <span className="ex-name">{loc?.name ?? 'Ejercicio'}</span>
                    {loc?.muscle && loc.muscle !== '—' ? <span className="muted ex-sub">{loc.muscle}</span> : null}
                  </div>
                </button>
              );
            })}
          </div>
        )}
        <div className="pay-modal-actions">
          <button type="button" className="btn secondary" onClick={onClose}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}

/** Lista de items de una rutina de intervalos: ejercicios (con duración por
 * tiempo), descansos, y circuitos (grupos de ejercicios adyacentes con rondas).
 * Los circuitos se dibujan como una caja que envuelve a sus miembros. */
function IntervalItemsList({
  items,
  onSave,
  onRemove,
  onMoveUp,
  onMoveDown,
  onOpenDetail,
  onAddToCircuit,
  onSetCircuitRounds,
  onUngroupCircuit,
}: {
  items: WorkoutExerciseWithExercise[];
  onSave: (id: string, patch: Partial<Pick<WorkoutExerciseRow, 'duration_seconds' | 'notes'>>) => void;
  onRemove: (id: string) => void;
  onMoveUp: (index: number) => void;
  onMoveDown: (index: number) => void;
  onOpenDetail: (exerciseId: string) => void;
  onAddToCircuit: (we: WorkoutExerciseWithExercise) => void;
  onSetCircuitRounds: (group: string, rounds: number) => void;
  onUngroupCircuit: (group: string) => void;
}): React.JSX.Element {
  const canCircuit = items.filter((i) => i.kind !== 'rest').length > 1;
  const out: React.JSX.Element[] = [];
  let i = 0;
  while (i < items.length) {
    const it = items[i];
    const g = it.circuit_group;
    // Corrida de items contiguos con el mismo circuit_group → caja de circuito.
    if (g && items[i + 1]?.circuit_group === g) {
      const run: { we: WorkoutExerciseWithExercise; index: number }[] = [];
      while (i < items.length && items[i].circuit_group === g) { run.push({ we: items[i], index: i }); i++; }
      out.push(
        <CircuitBox
          key={`circuit-${g}`}
          rounds={run[0].we.circuit_rounds ?? 1}
          onRoundsChange={(r) => onSetCircuitRounds(g, r)}
          onUngroup={() => onUngroupCircuit(g)}
        >
          {run.map(({ we, index }) => (
            <IntervalItemCard
              key={we.id}
              we={we}
              index={index}
              canCircuit={canCircuit}
              inCircuit
              onSave={onSave}
              onRemove={onRemove}
              onMoveUp={onMoveUp}
              onMoveDown={onMoveDown}
              onOpenDetail={onOpenDetail}
              onAddToCircuit={onAddToCircuit}
            />
          ))}
        </CircuitBox>,
      );
    } else {
      out.push(
        <IntervalItemCard
          key={it.id}
          we={it}
          index={i}
          canCircuit={canCircuit}
          inCircuit={false}
          onSave={onSave}
          onRemove={onRemove}
          onMoveUp={onMoveUp}
          onMoveDown={onMoveDown}
          onOpenDetail={onOpenDetail}
          onAddToCircuit={onAddToCircuit}
        />,
      );
      i++;
    }
  }
  return <>{out}</>;
}

/** Caja que envuelve a los ejercicios de un circuito, con header editable
 * "Circuito de X rondas" + Ungroup (estilo Hevy). */
function CircuitBox({
  rounds,
  onRoundsChange,
  onUngroup,
  children,
}: {
  rounds: number;
  onRoundsChange: (rounds: number) => void;
  onUngroup: () => void;
  children: React.ReactNode;
}): React.JSX.Element {
  const [draft, setDraft] = useState(String(rounds));
  useEffect(() => { setDraft(String(rounds)); }, [rounds]);
  return (
    <div className="circuit-box">
      <div className="circuit-head">
        <div className="circuit-head-left">
          <span>Circuito de</span>
          <input
            className="circuit-rounds-input"
            inputMode="numeric"
            value={draft}
            onChange={(e) => setDraft(e.target.value.replace(/\D/g, ''))}
            onBlur={() => { const n = Number(draft); if (n >= 1 && n !== rounds) onRoundsChange(n); else setDraft(String(rounds)); }}
          />
          <span>vueltas</span>
        </div>
        <button type="button" className="circuit-ungroup" onClick={onUngroup}>Desagrupar</button>
      </div>
      <div className="circuit-body">{children}</div>
    </div>
  );
}

/** Card de un item de intervalos: ejercicio (con input de segundos) o descanso
 * (card azul editable). */
function IntervalItemCard({
  we,
  index,
  canCircuit,
  inCircuit,
  onSave,
  onRemove,
  onMoveUp,
  onMoveDown,
  onOpenDetail,
  onAddToCircuit,
}: {
  we: WorkoutExerciseWithExercise;
  index: number;
  canCircuit: boolean;
  inCircuit: boolean;
  onSave: (id: string, patch: Partial<Pick<WorkoutExerciseRow, 'duration_seconds' | 'notes'>>) => void;
  onRemove: (id: string) => void;
  onMoveUp: (index: number) => void;
  onMoveDown: (index: number) => void;
  onOpenDetail: (exerciseId: string) => void;
  onAddToCircuit: (we: WorkoutExerciseWithExercise) => void;
}): React.JSX.Element {
  const { language } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [secs, setSecs] = useState(we.duration_seconds != null ? String(we.duration_seconds) : '');
  useEffect(() => { setSecs(we.duration_seconds != null ? String(we.duration_seconds) : ''); }, [we.duration_seconds]);

  const commitSecs = () => {
    const n = secs === '' ? null : Math.max(0, Number(secs));
    if (n !== we.duration_seconds) onSave(we.id, { duration_seconds: n });
  };

  if (we.kind === 'rest') {
    return (
      <div className="ivl-rest-card">
        <span className="ivl-rest-label">Descanso</span>
        <div className="ivl-secs">
          <input
            className="ivl-secs-input"
            inputMode="numeric"
            value={secs}
            onChange={(e) => setSecs(e.target.value.replace(/\D/g, ''))}
            onBlur={commitSecs}
          />
          <span className="ivl-secs-unit">seg</span>
        </div>
        <CardMenu
          open={menuOpen}
          onToggle={() => setMenuOpen((v) => !v)}
          items={[
            { label: 'Subir', onClick: () => onMoveUp(index) },
            { label: 'Bajar', onClick: () => onMoveDown(index) },
            { label: 'Quitar descanso', onClick: () => onRemove(we.id), danger: true },
          ]}
        />
      </div>
    );
  }

  const thumbStyle = we.exercise?.image_url ? { backgroundImage: `url(${we.exercise.image_url})` } : undefined;
  const exName = we.exercise ? localizedExercise(we.exercise, language).name : 'Ejercicio';
  return (
    <div className={`ivl-card${inCircuit ? ' in-circuit' : ''}`}>
      <div className="rex-head">
        <div className="rex-thumb" style={thumbStyle} onClick={() => we.exercise && onOpenDetail(we.exercise.id)} title="Ver detalle">
          {we.exercise?.image_url ? null : <DumbbellIcon size={18} />}
        </div>
        <span className="rex-name" onClick={() => we.exercise && onOpenDetail(we.exercise.id)}>{exName}</span>
        <div className="ivl-secs">
          <input
            className="ivl-secs-input"
            inputMode="numeric"
            value={secs}
            onChange={(e) => setSecs(e.target.value.replace(/\D/g, ''))}
            onBlur={commitSecs}
          />
          <span className="ivl-secs-unit">seg</span>
        </div>
        <CardMenu
          open={menuOpen}
          onToggle={() => setMenuOpen((v) => !v)}
          items={[
            { label: 'Ver detalle', onClick: () => we.exercise && onOpenDetail(we.exercise.id) },
            ...(inCircuit ? [] : canCircuit ? [{ label: 'Agregar a circuito', onClick: () => onAddToCircuit(we) }] : []),
            { label: 'Subir', onClick: () => onMoveUp(index) },
            { label: 'Bajar', onClick: () => onMoveDown(index) },
            { label: 'Quitar ejercicio', onClick: () => onRemove(we.id), danger: true },
          ]}
        />
      </div>
    </div>
  );
}

function initialSets(we: WorkoutExerciseWithExercise): WorkoutSet[] {
  if (we.sets_detail?.length) return we.sets_detail;
  const n = Math.max(we.sets ?? 1, 1);
  return Array.from({ length: n }, () => ({ reps: we.reps ?? '', kg: we.weight_kg ?? null }));
}

function ExerciseCard({
  we,
  index,
  dragging,
  supersetActive,
  supersetWithPrev,
  canSuperset,
  onSave,
  onRemove,
  onMoveUp,
  onMoveDown,
  onAddToSuperset,
  onRemoveFromSuperset,
  onOpenDetail,
  onDragStart,
  focusReps,
  onRepsFocused,
}: {
  we: WorkoutExerciseWithExercise;
  index: number;
  dragging: boolean;
  supersetActive: boolean;
  supersetWithPrev: boolean;
  canSuperset: boolean;
  onSave: (patch: Partial<Pick<WorkoutExerciseRow, 'sets' | 'reps' | 'rest_seconds' | 'weight_kg' | 'sets_detail' | 'notes'>>) => void;
  onRemove: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onAddToSuperset: () => void;
  onRemoveFromSuperset: () => void;
  onOpenDetail: () => void;
  onDragStart: (e: React.MouseEvent) => void;
  focusReps?: boolean;
  onRepsFocused?: () => void;
}): React.JSX.Element {
  const { language } = useTranslation();
  const thumbStyle = we.exercise?.image_url ? { backgroundImage: `url(${we.exercise.image_url})` } : undefined;
  const exName = we.exercise ? localizedExercise(we.exercise, language).name : 'Ejercicio';
  const [menuOpen, setMenuOpen] = useState(false);
  const [sets, setSets] = useState<WorkoutSet[]>(() => initialSets(we));
  const [note, setNote] = useState(we.notes ?? '');
  const firstRepsRef = useRef<HTMLInputElement>(null);

  // Al agregar el ejercicio (drag o click desde el picker), enfocamos el primer
  // campo de Reps para que el coach lo complete de una.
  useEffect(() => {
    if (focusReps) {
      firstRepsRef.current?.focus();
      firstRepsRef.current?.select();
      onRepsFocused?.();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusReps]);

  const badges = setBadges(sets);

  // Warning no bloqueante: alguna serie sin repeticiones.
  const missingReps = sets.some((s) => !String(s.reps ?? '').trim());
  // RPE objetivo activado = alguna serie ya tiene la key `rpe` (aunque sea null).
  const rpeEnabled = sets.some((s) => s.rpe !== undefined);

  // Persiste el array de sets + un resumen (sets/reps/weight_kg) para compat.
  const persistSets = (next: WorkoutSet[]) => {
    setSets(next);
    const first = next.find((s) => s.type !== 'warmup') ?? next[0];
    onSave({ sets_detail: next, sets: next.length, reps: first?.reps ?? '', weight_kg: first?.kg ?? null });
  };
  const setLocal = (i: number, field: 'reps' | 'kg', value: string) =>
    setSets((prev) => prev.map((s, idx) => (idx === i ? { ...s, [field]: field === 'kg' ? (value === '' ? null : Number(value)) : value } : s)));
  const addSet = () => persistSets([...sets, sets.length ? { ...sets[sets.length - 1] } : { reps: '', kg: null, ...(rpeEnabled ? { rpe: null } : {}) }]);
  const removeSet = (i: number) => persistSets(sets.filter((_, idx) => idx !== i));

  const setType = (i: number, type: SetType) =>
    persistSets(sets.map((s, idx) => {
      if (idx !== i) return s;
      const { type: _drop, ...rest } = s;
      return type === 'normal' ? rest : { ...rest, type };
    }));
  const setRpeLocal = (i: number, value: string) =>
    persistSets(sets.map((s, idx) => (idx === i ? { ...s, rpe: value === '' ? null : Number(value) } : s)));
  // Toggle "RPE objetivo": ON agrega la key `rpe` (null) a cada serie; OFF la
  // quita. Persiste en el JSON de sets_detail, sin columna dedicada.
  const toggleRpe = () =>
    persistSets(sets.map((s) => {
      if (rpeEnabled) { const { rpe: _drop, ...rest } = s; return rest; }
      return { ...s, rpe: s.rpe ?? null };
    }));

  const supersetItem = supersetActive
    ? { label: 'Quitar de superserie', onClick: onRemoveFromSuperset }
    : canSuperset
      ? { label: 'Agregar a superserie', onClick: onAddToSuperset }
      : null;

  return (
    <div
      className={`rex-card${dragging ? ' dragging' : ''}${supersetActive ? ' rex-card--superset' : ''}`}
      data-ex-index={index}
      onMouseDown={onDragStart}
    >
      {supersetActive && !supersetWithPrev && (
        <div className="rex-superset-tag"><span className="rex-superset-dot" aria-hidden />Superserie</div>
      )}
      <div className="rex-head">
        <span className="rex-grip" aria-hidden><GripIcon size={16} /></span>
        <div className="rex-thumb" style={thumbStyle} onClick={onOpenDetail} title="Ver detalle">
          {we.exercise?.image_url ? null : <DumbbellIcon size={18} />}
        </div>
        <span className="rex-name" onClick={onOpenDetail}>{exName}</span>
        <CardMenu
          open={menuOpen}
          onToggle={() => setMenuOpen((v) => !v)}
          items={[
            { label: 'Ver detalle', onClick: onOpenDetail },
            ...(supersetItem ? [supersetItem] : []),
            { label: 'Subir', onClick: onMoveUp },
            { label: 'Bajar', onClick: onMoveDown },
            { label: 'Quitar ejercicio', onClick: onRemove, danger: true },
          ]}
        />
      </div>

      <div className="rex-note">
        <label>Nota</label>
        <textarea
          className="hevy-input"
          rows={1}
          placeholder="Agregá una nota para este ejercicio"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => note !== (we.notes ?? '') && onSave({ notes: note || null })}
        />
      </div>

      <div className="rex-resttimer">
        <label>Descanso:</label>
        <select
          className="rex-select"
          defaultValue={String(we.rest_seconds ?? 0)}
          onChange={(e) => onSave({ rest_seconds: Number(e.target.value) || null })}
        >
          {REST_OPTIONS.map(([secs, label]) => (
            <option key={secs} value={secs}>{label}</option>
          ))}
        </select>

        <label className="toggle-switch rex-rpe-toggle" title="Mostrar RPE objetivo por serie">
          <input type="checkbox" checked={rpeEnabled} onChange={toggleRpe} />
          <span className="toggle-track"><span className="toggle-thumb" /></span>
          <span className="rex-rpe-toggle-label">RPE objetivo</span>
        </label>
      </div>

      <div className={`rex-sets3-head${rpeEnabled ? ' with-rpe' : ''}`}>
        <span>Serie</span>
        <span>Kg</span>
        <span>Reps</span>
        {rpeEnabled && <span>RPE</span>}
        <span />
      </div>
      {sets.map((s, i) => (
        <div className={`rex-sets3-row${rpeEnabled ? ' with-rpe' : ''}`} key={i}>
          <span className="rex-setnum rex-settype" title="Tipo de serie" style={s.type && s.type !== 'normal' ? { color: SET_TYPE_COLORS[s.type] } : undefined}>
            {badges[i]}
            <select aria-label={`Tipo de la serie ${i + 1}`} value={s.type ?? 'normal'} onChange={(e) => setType(i, e.target.value as SetType)}>
              {SET_TYPES.map((type) => <option key={type} value={type}>{SET_TYPE_LABELS[type].es}</option>)}
            </select>
          </span>
          <input
            className="rex-input"
            inputMode="decimal"
            placeholder="—"
            value={s.kg ?? ''}
            onChange={(e) => setLocal(i, 'kg', e.target.value)}
            onBlur={() => persistSets(sets)}
          />
          <input
            ref={i === 0 ? firstRepsRef : undefined}
            className="rex-input"
            placeholder="—"
            value={s.reps ?? ''}
            onChange={(e) => setLocal(i, 'reps', e.target.value)}
            onBlur={() => persistSets(sets)}
          />
          {rpeEnabled && (
            <select
              className="rex-input rex-rpe-select"
              value={s.rpe ?? ''}
              onChange={(e) => setRpeLocal(i, e.target.value)}
            >
              <option value="">—</option>
              {RPE_OPTIONS.map((v) => (
                <option key={v} value={v}>{v}</option>
              ))}
            </select>
          )}
          <button type="button" className="rex-set-x" title="Quitar serie" onClick={() => removeSet(i)}>✕</button>
        </div>
      ))}
      {missingReps && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, fontSize: 11.5, color: 'var(--warning)' }}>
          <span aria-hidden>⚠</span> Este ejercicio tiene series sin repeticiones — no van a sumar volumen.
        </div>
      )}
      <button type="button" className="rex-add-set" onClick={addSet}>+ Agregar serie</button>
    </div>
  );
}

function ExercisePickerPanel({
  onPick,
  onDetail,
  onDragOverIndex,
}: {
  onPick: (ex: CatalogExercise, insertAt?: number) => void;
  onDetail: (id: string) => void;
  onDragOverIndex: (index: number | null) => void;
}): React.JSX.Element {
  const { language } = useTranslation();
  const navigate = useNavigate();

  // Calcula en qué índice de la rutina se insertaría el ejercicio según la
  // posición del cursor respecto a las cards existentes (mitad de arriba →
  // antes de esa card; mitad de abajo → después). Sin cards debajo → al final.
  const computeInsertIndex = (clientY: number): number => {
    const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-routine-drop] [data-ex-index]'));
    for (const card of cards) {
      const rect = card.getBoundingClientRect();
      const mid = rect.top + rect.height / 2;
      if (clientY < mid) return Number(card.dataset.exIndex);
    }
    return cards.length;
  };

  // Drag desde el picker hacia la rutina: se arrastra la fila, se muestra
  // una card fantasma "hueco" en la posición de inserción (igual que al
  // reordenar), y al soltar sobre la columna de la rutina se agrega ahí.
  const startPickerDrag = (e: React.MouseEvent, ex: CatalogExercise) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('.picker-add')) return; // el + tiene su propio click
    const row = (e.target as HTMLElement).closest<HTMLElement>('.picker-row');
    if (!row) return;
    const startX = e.clientX, startY = e.clientY;
    let moved = false;
    let ghost: ReturnType<typeof createDragGhost> | null = null;
    let overDrop = false;
    let lastIndex = 0;

    const onMove = (ev: MouseEvent) => {
      if (!moved) {
        if (Math.abs(ev.clientX - startX) < 5 && Math.abs(ev.clientY - startY) < 5) return;
        moved = true;
        document.body.classList.add('is-dragging-card');
        ghost = createDragGhost(row, { clientX: startX, clientY: startY });
      }
      ghost?.move(ev);
      const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
      const dropCol = el?.closest<HTMLElement>('[data-routine-drop]') ?? null;
      overDrop = !!dropCol;
      if (dropCol) lastIndex = computeInsertIndex(ev.clientY);
      onDragOverIndex(dropCol ? lastIndex : null);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (!moved) return;
      ghost?.destroy();
      document.body.classList.remove('is-dragging-card');
      // Suprimir el click que abre el detalle tras el drag.
      const suppress = (ce: MouseEvent) => { ce.stopPropagation(); ce.preventDefault(); };
      window.addEventListener('click', suppress, { capture: true });
      setTimeout(() => window.removeEventListener('click', suppress, { capture: true }), 300);
      if (overDrop) onPick(ex, lastIndex);
      onDragOverIndex(null);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CatalogExercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [equipment, setEquipment] = useState('');
  const [source, setSource] = useState<'all' | 'mine' | 'reset'>('all');
  const [muscle, setMuscle] = useState('');

  // Cargamos todo una vez y filtramos en cliente (busca por nombre ES y EN).
  useEffect(() => {
    let active = true;
    void (async () => {
      const data = await fetchExerciseCatalog<CatalogExercise>('id, name, image_url, target_muscles, equipment, metadata, trainer_id');
      if (!active) return;
      setResults(data);
      setLoading(false);
    })();
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => {
    return results
      .map((ex) => ({ ex, loc: localizedExercise(ex, language) }))
      .filter(({ ex, loc }) =>
        matchesSearch(query, loc.name, ex.name) &&
        (source === 'all' || (source === 'mine') === !!ex.trainer_id) &&
        (!equipment || equipmentKind(ex.equipment, ex.name) === equipment) &&
        (!muscle || (ex.target_muscles ?? []).includes(muscle)))
      .sort((a, b) => a.loc.name.localeCompare(b.loc.name));
  }, [results, query, language, source, equipment, muscle]);

  return (
    <div className="card summary-card">
      <div className="picker-head">
        <div className="picker-source" role="radiogroup" aria-label="Librería">
          {([['all', 'Todos'], ['mine', 'Mis ejercicios'], ['reset', 'Reset']] as const).map(([value, label]) => (
            <button key={value} type="button" role="radio" aria-checked={source === value} className={source === value ? 'on' : ''} onClick={() => setSource(value)}>{label}</button>
          ))}
        </div>
        <button type="button" className="link-blue" onClick={() => navigate('/exercises?seccion=mis')}>
          <PlusIcon size={15} /> Nuevo
        </button>
      </div>
      <div className="picker-filters">
        <select className="picker-select" value={equipment} onChange={(e) => setEquipment(e.target.value)}>
          <option value="">Equipo</option>
          {EQUIPMENT_KINDS.map((kind) => <option key={kind} value={kind}>{EQUIPMENT_LABELS[kind][language]}</option>)}
        </select>
        <select className="picker-select" value={muscle} onChange={(e) => setMuscle(e.target.value)}>
          <option value="">Músculos</option>
          {MUSCLE_FILTERS.map((m) => <option key={m.value} value={m.value}>{m[language]}</option>)}
        </select>
      </div>
      <div className="search-field" style={{ width: '100%', marginBottom: 12 }}>
        <input
          style={{ width: '100%' }}
          placeholder="Buscar ejercicios…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div style={{ maxHeight: 520, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
        {loading ? (
          <div className="muted" style={{ padding: 12 }}>Buscando…</div>
        ) : filtered.length === 0 ? (
          <div className="muted" style={{ padding: 12 }}>Sin resultados.</div>
        ) : (
          filtered.map(({ ex, loc }) => (
            <div key={ex.id} className="picker-row" onClick={() => onDetail(ex.id)} onMouseDown={(e) => startPickerDrag(e, ex)}>
              <div
                className="ex-thumb ex-thumb-icon"
                aria-hidden
                style={ex.image_url ? { backgroundImage: `url(${ex.image_url})` } : undefined}
              >
                {ex.image_url ? null : <DumbbellIcon size={14} />}
              </div>
              <div className="ex-info">
                <span className="ex-name">{loc.name}</span>
                {loc.muscle && loc.muscle !== '—' ? <span className="muted ex-sub">{loc.muscle}</span> : null}
              </div>
              <button
                type="button"
                className="picker-add"
                onClick={(e) => { e.stopPropagation(); onPick(ex); }}
                title="Agregar a la rutina"
              >
                <PlusIcon size={15} />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
