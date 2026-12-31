import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { createDefaultCardioPlan, cardioEstimatedMinutes, parseCardioPlan, summarizeCardioPlan, intervalBlocks } from '@reset-fitness/shared';
import type {
  ExerciseRow,
  Json,
  ProgramRow,
  TrainingDayRow,
  TrainingPhaseRow,
  WorkoutExerciseRow,
  WorkoutFormat,
  WorkoutRow,
} from '@reset-fitness/shared/types/database';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { Spinner, ConfirmDialog } from '@/components/ui';
import { PlusIcon, ChevronDownIcon, CheckIcon, GripIcon, DumbbellIcon, TimerIcon, HeartIcon } from '@/components/icons';
import { AssignProgramModal } from '@/components/AssignProgramModal';
import { CardMenu } from '@/components/CardMenu';
import { CardioProfile, CardioStepList } from '@/components/CardioPlanView';
import { startSortableDrag } from '@/lib/sortableDrag';
import { useTranslation } from '@/hooks/useTranslation';
import { localizedExercise } from '@/lib/exerciseI18n';
import { intervalSummary } from '@/lib/intervalSummary';
import { copyWorkout } from '@/lib/copyRoutine';

type CatalogExercise = Pick<ExerciseRow, 'id' | 'name' | 'image_url' | 'target_muscles' | 'metadata'>;
type WorkoutExerciseWithExercise = WorkoutExerciseRow & { exercise: CatalogExercise | null };
type DayWithWorkout = TrainingDayRow & {
  workout: (WorkoutRow & { exercises: WorkoutExerciseWithExercise[] }) | null;
};

const WEEKDAY_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/** Un programa nuevo siempre tiene una única fase contenedora (invisible acá) —
 * ver comentario en la migración 20260708010000_program_library.sql. Si por
 * algún motivo no existe todavía, se crea al cargar. */
export function ProgramEditorPage(): React.JSX.Element {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const nameInputRef = useRef<HTMLInputElement>(null);
  const { session } = useAuth();
  const trainerId = session?.user.id ?? null;
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { language } = useTranslation();

  const [program, setProgram] = useState<ProgramRow | null>(null);
  const [phases, setPhases] = useState<TrainingPhaseRow[]>([]);
  const [deletingPhase, setDeletingPhase] = useState(false);
  const [allDays, setDays] = useState<DayWithWorkout[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DayWithWorkout | null>(null);
  const [draggedDayIndex, setDraggedDayIndex] = useState<number | null>(null);
  const [copyTarget, setCopyTarget] = useState<DayWithWorkout | null>(null);
  const [copyPrograms, setCopyPrograms] = useState<ProgramRow[]>([]);
  const [assignDayTarget, setAssignDayTarget] = useState<DayWithWorkout | null>(null);
  const [newRoutineOpen, setNewRoutineOpen] = useState(false);

  const [nameDraft, setNameDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [durationDraft, setDurationDraft] = useState('');

  const load = useCallback(async () => {
    if (!id || !trainerId) return;
    try {
      const { data: programRow, error: pErr } = await supabase.from('programs').select('*').eq('id', id).maybeSingle();
      if (pErr) throw pErr;
      if (!programRow) { setError('Programa no encontrado.'); setLoading(false); return; }
      const p = programRow as ProgramRow;
      setProgram(p);
      setNameDraft(p.name);
      setNoteDraft(p.note ?? '');
      setDurationDraft(p.duration_weeks ? String(p.duration_weeks) : '');

      const { data: phaseRows } = await supabase
        .from('training_phases')
        .select('*')
        .eq('program_key', p.program_key)
        .order('sort_order');
      const phaseList = (phaseRows as TrainingPhaseRow[] | null) ?? [];
      if (phaseList.length === 0) {
        const { data: created } = await supabase
          .from('training_phases')
          .insert({ program_key: p.program_key, trainer_id: trainerId, phase_number: 1, name: p.name, sort_order: 0, is_active: true })
          .select()
          .single();
        phaseList.push(created as TrainingPhaseRow);
      }
      setPhases(phaseList);

      const { data: dayRows, error: dErr } = await supabase
        .from('training_days')
        .select('*, workout:workouts(*, exercises:workout_exercises(sort_order, *, exercise:exercises(id, name, image_url, target_muscles, metadata)))')
        .in('phase_id', phaseList.map((phase) => phase.id))
        .order('day_number');
      if (dErr) throw dErr;
      setDays((dayRows ?? []) as unknown as DayWithWorkout[]);
      setError(null);
    } catch {
      setError('No pudimos cargar el programa.');
    } finally {
      setLoading(false);
    }
  }, [id, trainerId]);

  useEffect(() => { void load(); }, [load]);

  // La etapa abierta va en la dirección: al volver de una rutina se cae en la misma.
  const phase = phases.find((p) => p.id === searchParams.get('etapa')) ?? phases[0] ?? null;
  const phaseId = phase?.id ?? null;
  const days = useMemo(() => allDays.filter((day) => day.phase_id === phaseId), [allDays, phaseId]);
  const openPhase = (next: string) => setSearchParams({ etapa: next }, { replace: true });

  const savePhase = async (patch: Partial<Pick<TrainingPhaseRow, 'name' | 'description' | 'duration_weeks'>>) => {
    if (!phase) return;
    const next = phases.map((p) => (p.id === phase.id ? { ...p, ...patch } : p));
    setPhases(next);
    const { error: saveError } = await supabase.from('training_phases').update(patch).eq('id', phase.id);
    if (saveError) { showToast('error', 'No pudimos guardar la etapa.'); void load(); return; }
    if ('duration_weeks' in patch) await syncProgramWeeks(next);
  };

  /** El programa dura lo que suman sus etapas. */
  const syncProgramWeeks = async (list: TrainingPhaseRow[]) => {
    if (list.length < 2 || list.some((p) => !p.duration_weeks)) return;
    const total = list.reduce((sum, p) => sum + p.duration_weeks!, 0);
    if (total === program?.duration_weeks) return;
    setDurationDraft(String(total));
    await saveProgramField({ duration_weeks: total });
  };

  const addPhase = async () => {
    if (!program || !trainerId || !phase) return;
    let list = phases;
    // La primera vez, lo que ya había pasa a ser la etapa 1.
    if (list.length === 1) {
      const first = { name: 'Etapa 1', duration_weeks: program.duration_weeks ?? 4 };
      await supabase.from('training_phases').update(first).eq('id', phase.id);
      list = [{ ...phase, ...first }];
    }
    const last = list[list.length - 1]!;
    const { data, error: addError } = await supabase.from('training_phases')
      .insert({ program_key: program.program_key, trainer_id: trainerId, phase_number: last.phase_number + 1, name: `Etapa ${list.length + 1}`, sort_order: last.sort_order + 1, is_active: true, duration_weeks: 4 })
      .select().single();
    if (addError) { showToast('error', 'No pudimos agregar la etapa.'); void load(); return; }
    list = [...list, data as TrainingPhaseRow];
    setPhases(list);
    openPhase((data as TrainingPhaseRow).id);
    await syncProgramWeeks(list);
  };

  const deletePhase = async () => {
    setDeletingPhase(false);
    if (!phase || phases.length < 2) return;
    const workoutIds = days.map((day) => day.workout?.id).filter((workoutId): workoutId is string => !!workoutId);
    await supabase.from('training_phases').delete().eq('id', phase.id);
    if (workoutIds.length > 0) await supabase.from('workouts').delete().in('id', workoutIds);
    const list = phases.filter((p) => p.id !== phase.id);
    setPhases(list);
    openPhase(list[0]!.id);
    await syncProgramWeeks(list);
  };

  // Programa recién creado (?new=1): enfocar y seleccionar el nombre para
  // que el coach lo escriba directo, y limpiar el flag de la URL.
  useEffect(() => {
    if (!program || searchParams.get('new') !== '1') return;
    nameInputRef.current?.focus();
    nameInputRef.current?.select();
    setSearchParams({}, { replace: true });
  }, [program, searchParams, setSearchParams]);

  const saveProgramField = async (patch: Partial<Pick<ProgramRow, 'name' | 'note' | 'duration_weeks'>>) => {
    if (!program) return;
    await supabase.from('programs').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', program.id);
    setProgram((prev) => (prev ? { ...prev, ...patch } : prev));
    // El alumno ve el nombre de la fase: acompaña al del programa. En la copia de
    // un alumno ("Plan · Ana") no lleva el agregado con su nombre.
    if (patch.name && phase && phases.length === 1) {
      const suffix = program.name.startsWith(phase.name) ? program.name.slice(phase.name.length) : '';
      const name = suffix && patch.name.endsWith(suffix) ? patch.name.slice(0, -suffix.length) : patch.name;
      await supabase.from('training_phases').update({ name }).eq('id', phase.id);
      setPhases([{ ...phase, name }]);
    }
  };

  const addRoutine = async (format: WorkoutFormat, title?: string) => {
    if (!trainerId || !phaseId) return;
    const nextNumber = days.reduce((m, d) => Math.max(m, d.day_number), 0) + 1;
    const routineTitle = title?.trim() || `Rutina ${nextNumber}`;
    const cardioPlan = format === 'cardio' ? createDefaultCardioPlan() : null;
    const dayType = cardioPlan ? 'cardio' : 'fuerza';
    const { data: workout, error: wErr } = await supabase
      .from('workouts')
      .insert({
        trainer_id: trainerId,
        title: routineTitle,
        workout_type: dayType,
        blocks: 1,
        format,
        ...(cardioPlan ? { cardio_plan: cardioPlan as unknown as Json, duration_min: cardioEstimatedMinutes(cardioPlan) } : {}),
      })
      .select('id')
      .single();
    if (wErr || !workout) { showToast('error', 'No pudimos crear la rutina.'); return; }
    const { data: newDay } = await supabase.from('training_days').insert({
      phase_id: phaseId,
      day_number: nextNumber,
      title: routineTitle,
      day_type: dayType,
      workout_id: (workout as { id: string }).id,
      sort_order: days.length,
    }).select('id').single();
    // Abre directo el editor de la rutina recién creada (como al crear un programa).
    const newDayId = (newDay as { id: string } | null)?.id;
    if (newDayId) navigate(`/routines/${newDayId}`);
    else await load();
  };

  const confirmDeleteRoutine = async () => {
    if (!deleteTarget) return;
    const day = deleteTarget;
    if (day.workout) await supabase.from('workout_exercises').delete().eq('workout_id', day.workout.id);
    await supabase.from('training_days').delete().eq('id', day.id);
    if (day.workout) await supabase.from('workouts').delete().eq('id', day.workout.id);
    setDeleteTarget(null);
    await load();
  };

  const renameRoutine = async (dayId: string, title: string) => {
    const workoutId = days.find((d) => d.id === dayId)?.workout?.id;
    await supabase.from('training_days').update({ title }).eq('id', dayId);
    // La app del alumno muestra el título del workout: tienen que ir juntos.
    if (workoutId) await supabase.from('workouts').update({ title }).eq('id', workoutId);
    setDays((prev) => prev.map((d) => (d.id === dayId ? { ...d, title } : d)));
  };

  // Reorden con card fantasma y reordenamiento visual en vivo (helper compartido).
  const reorderRoutinesLocal = (from: number, to: number) => {
    setDays((prev) => {
      const items = prev.filter((d) => d.phase_id === phaseId).sort((a, b) => a.day_number - b.day_number);
      if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return prev;
      const [moved] = items.splice(from, 1);
      items.splice(to, 0, moved);
      return [...prev.filter((d) => d.phase_id !== phaseId), ...items.map((d, i) => ({ ...d, day_number: i + 1 }))];
    });
  };
  const commitRoutineOrder = async () => {
    const items = [...days].sort((a, b) => a.day_number - b.day_number);
    await Promise.all(items.map((d, i) => supabase.from('training_days').update({ day_number: i + 1 }).eq('id', d.id)));
  };
  const startRoutineDrag = (e: React.MouseEvent, fromIndex: number) =>
    startSortableDrag({
      event: e, index: fromIndex, cardSelector: '.routine-row', dataAttr: 'routineIndex',
      move: reorderRoutinesLocal, commit: () => void commitRoutineOrder(), setDragIndex: setDraggedDayIndex,
    });

  const duplicateRoutine = async (day: DayWithWorkout) => {
    if (!trainerId || !phaseId) return;
    const nextNumber = days.reduce((m, d) => Math.max(m, d.day_number), 0) + 1;
    const newWorkoutId = await copyWorkout(day, trainerId, `${day.title} (copia)`);
    if (!newWorkoutId) { showToast('error', 'No pudimos duplicar la rutina.'); return; }
    await supabase.from('training_days').insert({
      phase_id: phaseId,
      day_number: nextNumber,
      title: `${day.title} (copia)`,
      day_type: day.day_type,
      workout_id: newWorkoutId,
      sort_order: days.length,
    });
    showToast('success', 'Rutina duplicada.');
    await load();
  };

  const openCopyToProgram = async (day: DayWithWorkout) => {
    if (!trainerId) return;
    setCopyTarget(day);
    const { data } = await supabase
      .from('programs')
      .select('*')
      .eq('trainer_id', trainerId)
      .neq('id', program?.id ?? '')
      .order('name');
    setCopyPrograms((data as ProgramRow[] | null) ?? []);
  };

  const copyRoutineToProgram = async (targetProgram: ProgramRow) => {
    if (!copyTarget || !trainerId) return;
    const day = copyTarget;
    let { data: phaseRows } = await supabase
      .from('training_phases')
      .select('*')
      .eq('program_key', targetProgram.program_key)
      .order('sort_order')
      .limit(1);
    let targetPhase = ((phaseRows as TrainingPhaseRow[] | null) ?? [])[0];
    if (!targetPhase) {
      const { data: created } = await supabase
        .from('training_phases')
        .insert({ program_key: targetProgram.program_key, trainer_id: trainerId, phase_number: 1, name: targetProgram.name, sort_order: 0, is_active: true })
        .select()
        .single();
      targetPhase = created as TrainingPhaseRow;
    }
    const { data: existingDays } = await supabase.from('training_days').select('day_number').eq('phase_id', targetPhase.id);
    const nextNumber = ((existingDays as { day_number: number }[] | null) ?? []).reduce((m, d) => Math.max(m, d.day_number), 0) + 1;

    const newWorkoutId = await copyWorkout(day, trainerId, day.title);
    if (!newWorkoutId) { showToast('error', 'No pudimos copiar la rutina.'); return; }
    await supabase.from('training_days').insert({
      phase_id: targetPhase.id,
      day_number: nextNumber,
      title: day.title,
      day_type: day.day_type,
      workout_id: newWorkoutId,
      sort_order: nextNumber - 1,
      day_of_week: day.day_of_week,
    });
    setCopyTarget(null);
    showToast('success', `Rutina copiada a "${targetProgram.name}".`);
  };

  const assignToDay = async (day: DayWithWorkout, weekday: number | null) => {
    await supabase.from('training_days').update({ day_of_week: weekday }).eq('id', day.id);
    setDays((prev) => prev.map((d) => (d.id === day.id ? { ...d, day_of_week: weekday } : d)));
    setAssignDayTarget(null);
  };

  const duplicateProgram = async () => {
    if (!program) return;
    const { data: newId, error: cloneErr } = await supabase.rpc('clone_program', {
      p_program_id: program.id,
      p_new_name: `${program.name} (copia)`,
      p_client_id: null,
    });
    if (cloneErr || !newId) { showToast('error', 'No pudimos duplicar el programa.'); return; }
    showToast('success', 'Programa duplicado.');
    navigate(`/programs/${newId}`);
  };

  // ── Resumen de fuerza (series por músculo principal) y de cardio ──
  const summary = useMemo(() => {
    let totalExercises = 0;
    let totalSets = 0;
    let cardioSessions = 0;
    let cardioMinutes = 0;
    const muscleCount = new Map<string, number>();
    for (const day of days) {
      if (day.workout?.format === 'cardio') {
        cardioSessions += 1;
        cardioMinutes += day.workout.duration_min ?? 0;
        continue;
      }
      for (const we of day.workout?.exercises ?? []) {
        if (we.kind === 'rest') continue;
        totalExercises += 1;
        // Los intervalos van por tiempo: no suman series.
        if (day.workout?.format === 'interval') continue;
        const sets = we.sets ?? 0;
        totalSets += sets;
        const muscle = we.exercise ? localizedExercise(we.exercise, language).muscle : '—';
        if (muscle !== '—') muscleCount.set(muscle, (muscleCount.get(muscle) ?? 0) + sets);
      }
    }
    const muscleRows = Array.from(muscleCount.entries()).sort((a, b) => b[1] - a[1]);
    return { totalExercises, totalSets, cardioSessions, cardioMinutes, muscleRows };
  }, [days, language]);

  if (loading) return <div style={{ display: 'flex', justifyContent: 'center', padding: 64 }}><Spinner size={28} /></div>;
  if (error || !program) return <div><Link to="/programs" className="back-link">← Volver a programas</Link><div className="empty-state"><div className="t">{error ?? 'Programa no encontrado'}</div></div></div>;

  const sortedDays = [...days].sort((a, b) => a.day_number - b.day_number);

  return (
    <div>
      <div className="prog-editor-head">
        <button type="button" className="prog-editor-back" onClick={() => navigate('/programs')} aria-label="Volver a programas">←</button>
        <h1 className="prog-editor-title">Editar programa</h1>
        <button type="button" className="btn secondary sm" onClick={() => void duplicateProgram()}>Duplicar</button>
        <button type="button" className="btn blue sm" onClick={() => setAssignOpen(true)}>Asignar programa</button>
      </div>

      <div className="prog-editor-grid">
        <div>
          <div className="prog-fields-row">
            <div>
              <div className="field-label">Título del programa</div>
              <input
                ref={nameInputRef}
                className="hevy-input"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={() => nameDraft.trim() && nameDraft !== program.name && void saveProgramField({ name: nameDraft.trim() })}
              />
            </div>
            <div>
              <div className="field-label">Duración</div>
              <DurationSelect
                value={durationDraft}
                onChange={(next) => {
                  setDurationDraft(next);
                  const n = next ? Number(next) : null;
                  if (n !== program.duration_weeks) void saveProgramField({ duration_weeks: n });
                }}
              />
            </div>
          </div>
          <div style={{ marginTop: 16 }}>
            <div className="field-label">Nota del programa</div>
            <textarea
              className="hevy-input"
              placeholder="Agregá una breve descripción del programa"
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              onBlur={() => noteDraft !== (program.note ?? '') && void saveProgramField({ note: noteDraft || null })}
            />
          </div>

          <PhaseBar phases={phases} selected={phaseId} onSelect={openPhase} onAdd={() => void addPhase()} />
          {phase && phases.length > 1 && (
            <PhaseFields key={phase.id} phase={phase} onSave={(patch) => void savePhase(patch)} onDelete={() => setDeletingPhase(true)} />
          )}

          <div className="routines-bar">
            <div className="routines-bar-title">Rutinas <span className="count-chip">{sortedDays.length}</span></div>
            <button type="button" className="btn blue sm" onClick={() => setNewRoutineOpen(true)}>
              <PlusIcon size={14} /> Agregar rutina
            </button>
          </div>

          {sortedDays.length > 0 && <WeekStrip days={sortedDays} onOpen={(dayId) => navigate(`/routines/${dayId}`)} />}

          {sortedDays.length === 0 ? (
            <div className="prog-drop">Este programa no tiene rutinas todavía. <button type="button" className="link-blue" onClick={() => setNewRoutineOpen(true)}>Agregar rutina</button></div>
          ) : (
            sortedDays.map((day, index) => (
              <RoutineCard
                key={day.id}
                day={day}
                index={index}
                dragging={draggedDayIndex === index}
                onOpen={() => navigate(`/routines/${day.id}`)}
                onRename={(title) => void renameRoutine(day.id, title)}
                onDuplicate={() => void duplicateRoutine(day)}
                onDelete={() => setDeleteTarget(day)}
                onCopyToProgram={() => void openCopyToProgram(day)}
                onAssignDay={() => setAssignDayTarget(day)}
                onDragStart={(e) => startRoutineDrag(e, index)}
              />
            ))
          )}
        </div>

        <div className="card summary-card">
          <div className="summary-title">{phases.length > 1 ? 'Resumen de la etapa' : 'Resumen'}</div>
          <SummaryRow label="Total de ejercicios" value={summary.totalExercises} />
          {summary.totalSets > 0 && <SummaryRow label="Total de series" value={summary.totalSets} />}

          {summary.cardioSessions > 0 && <SummaryRow label="Sesiones de cardio" value={summary.cardioSessions} />}
          {summary.cardioMinutes > 0 && <SummaryRow label="Minutos de cardio (aprox.)" value={summary.cardioMinutes} />}

          {summary.muscleRows.length > 0 && (
            <>
              <div className="msum-head"><span className="msum-title">Series por grupo muscular</span></div>
              <div className="msum-thead">
                <span>Grupo muscular</span>
                <span>Series</span>
              </div>
              {summary.muscleRows.map(([muscle, sets]) => (
                <div key={muscle} className="msum-row">
                  <span className="m">{muscle}</span>
                  <span className="s">{sets}</span>
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      {assignOpen && <AssignProgramModal program={program} onClose={() => setAssignOpen(false)} />}

      <ConfirmDialog
        open={!!deleteTarget}
        title="Eliminar rutina"
        message={`¿Eliminar "${deleteTarget?.title}"? Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
        cancelLabel="Cancelar"
        onConfirm={() => void confirmDeleteRoutine()}
        onCancel={() => setDeleteTarget(null)}
        danger
      />

      <ConfirmDialog
        open={deletingPhase}
        title="Eliminar etapa"
        message={`¿Eliminar "${phase?.name}" con ${days.length === 1 ? 'su rutina' : `sus ${days.length} rutinas`}? Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
        cancelLabel="Cancelar"
        onConfirm={() => void deletePhase()}
        onCancel={() => setDeletingPhase(false)}
        danger
      />

      {copyTarget && (
        <div className="invite-qr-backdrop" onClick={() => setCopyTarget(null)}>
          <div className="add-client-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ fontWeight: 700, fontSize: 17, marginBottom: 16 }}>Copiar "{copyTarget.title}" a…</div>
            {copyPrograms.length === 0 ? (
              <p className="muted">No hay otros programas todavía.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 320, overflowY: 'auto' }}>
                {copyPrograms.map((p) => (
                  <button key={p.id} type="button" className="client-row-menu-item" onClick={() => void copyRoutineToProgram(p)}>{p.name}</button>
                ))}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 20 }}>
              <button type="button" className="btn secondary" onClick={() => setCopyTarget(null)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {assignDayTarget && (
        <div className="invite-qr-backdrop" onClick={() => setAssignDayTarget(null)}>
          <div className="add-client-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ fontWeight: 700, fontSize: 17, marginBottom: 16 }}>Asignar día — "{assignDayTarget.title}"</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {WEEKDAY_NAMES.map((name, i) => (
                <button
                  key={i}
                  type="button"
                  className={`client-row-menu-item${assignDayTarget.day_of_week === i ? ' danger' : ''}`}
                  onClick={() => void assignToDay(assignDayTarget, i)}
                >
                  {name}
                </button>
              ))}
              {assignDayTarget.day_of_week !== null && (
                <button type="button" className="client-row-menu-item" onClick={() => void assignToDay(assignDayTarget, null)}>
                  Quitar día asignado
                </button>
              )}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 20 }}>
              <button type="button" className="btn secondary" onClick={() => setAssignDayTarget(null)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}

      {newRoutineOpen && (
        <NewRoutineModal
          onClose={() => setNewRoutineOpen(false)}
          onCreate={(format, title) => { setNewRoutineOpen(false); void addRoutine(format, title); }}
        />
      )}
    </div>
  );
}

const ROUTINE_FORMATS: { format: WorkoutFormat; label: string; desc: string; Icon: (p: { size?: number }) => React.JSX.Element }[] = [
  { format: 'gym', label: 'Gimnasio', desc: 'Ejercicios con series, reps y peso.', Icon: DumbbellIcon },
  { format: 'interval', label: 'Intervalos', desc: 'Por tiempo: HIIT, TABATA, funcional.', Icon: TimerIcon },
  { format: 'cardio', label: 'Cardio', desc: 'Por pasos: calentamiento, ritmo, pausas y ciclos.', Icon: HeartIcon },
];

/** Modal para crear una rutina eligiendo su formato (Gimnasio / Intervalos /
 * Cardio) y, opcionalmente, un nombre. */
function NewRoutineModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (format: WorkoutFormat, title?: string) => void;
}): React.JSX.Element {
  const [format, setFormat] = useState<WorkoutFormat>('gym');
  const [name, setName] = useState('');
  return (
    <div className="invite-qr-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="new-routine-modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ fontWeight: 700, fontSize: 19, marginBottom: 4 }}>Nueva rutina</div>
        <div className="muted" style={{ fontSize: 13.5, marginBottom: 18 }}>Elegí el tipo de rutina. Podés cambiarle el nombre ahora o después.</div>

        <label className="field-label" htmlFor="new-routine-name">Nombre (opcional)</label>
        <input
          id="new-routine-name"
          className="hevy-input"
          style={{ marginBottom: 18 }}
          placeholder="Ej. Día 1 Piernas"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />

        <div className="field-label" style={{ marginBottom: 8 }}>Tipo de rutina</div>
        <div className="routine-format-list">
          {ROUTINE_FORMATS.map(({ format: f, label, desc, Icon }) => (
            <button
              key={f}
              type="button"
              className={`routine-format-card${format === f ? ' selected' : ''}`}
              onClick={() => setFormat(f)}
            >
              <span className="routine-format-icon"><Icon size={20} /></span>
              <span className="routine-format-text">
                <span className="routine-format-label">{label}</span>
                <span className="routine-format-desc">{desc}</span>
              </span>
              {format === f && <span className="routine-format-check"><CheckIcon size={18} /></span>}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 22 }}>
          <button type="button" className="btn secondary" onClick={onClose}>Cancelar</button>
          <button type="button" className="btn blue" onClick={() => onCreate(format, name || undefined)}>Crear rutina</button>
        </div>
      </div>
    </div>
  );
}

const DURATION_OPTIONS = ['', ...Array.from({ length: 52 }, (_, i) => String(i + 1))];

function durationLabel(v: string): string {
  if (!v) return 'Sin límite';
  const n = Number(v);
  return `${n} ${n === 1 ? 'semana' : 'semanas'}`;
}

/** Dropdown custom (no <select> nativo) — look & feel de app.hevycoach.com:
 * trigger con chevron, lista scrolleable con fila activa resaltada. */
function DurationSelect({ value, onChange }: { value: string; onChange: (v: string) => void }): React.JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <div className="dur-select">
      <button type="button" className={`hevy-input dur-select-trigger${open ? ' open' : ''}`} onClick={() => setOpen((v) => !v)}>
        <span>{durationLabel(value)}</span>
        <ChevronDownIcon size={16} className="dur-select-chevron" />
      </button>
      {open && (
        <>
          <div className="dur-select-backdrop" onClick={() => setOpen(false)} />
          <div className="dur-select-list">
            {DURATION_OPTIONS.map((opt) => (
              <button
                key={opt || 'unlimited'}
                type="button"
                className={`dur-select-opt${opt === value ? ' active' : ''}`}
                onClick={() => { onChange(opt); setOpen(false); }}
              >
                {durationLabel(opt)}
                {opt === value && <CheckIcon size={14} />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** La semana de un vistazo: qué rutina toca cada día. */
function WeekStrip({ days, onOpen }: { days: DayWithWorkout[]; onOpen: (dayId: string) => void }): React.JSX.Element {
  const unassigned = days.filter((d) => d.day_of_week === null).length;
  return (
    <div style={{ marginBottom: 16 }}>
      <div className="week-strip">
        {WEEKDAY_NAMES.map((name, i) => {
          const items = days.filter((d) => d.day_of_week === i);
          return (
            <div key={name} className="week-cell">
              <div className="week-cell-day">{name.slice(0, 3)}</div>
              {items.length === 0
                ? <span className="week-cell-rest">Descanso</span>
                : items.map((d) => (
                  <button key={d.id} type="button" className={`week-chip${d.workout?.format === 'cardio' ? ' cardio' : ''}`} onClick={() => onOpen(d.id)} title={d.title}>
                    {d.title}
                  </button>
                ))}
            </div>
          );
        })}
      </div>
      {unassigned > 0 && (
        <p className="muted" style={{ fontSize: 12.5, margin: '8px 0 0' }}>
          {unassigned === 1 ? 'Hay 1 rutina sin día.' : `Hay ${unassigned} rutinas sin día.`} Usá el menú ⋮ → "Asignar a un día".
        </p>
      )}
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: number }): React.JSX.Element {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
      <span className="muted" style={{ fontSize: 13 }}>{label}</span>
      <span style={{ fontWeight: 700, fontSize: 15 }}>{value}</span>
    </div>
  );
}

function RoutineCard({
  day,
  index,
  dragging,
  onOpen,
  onRename,
  onDuplicate,
  onDelete,
  onCopyToProgram,
  onAssignDay,
  onDragStart,
}: {
  day: DayWithWorkout;
  index: number;
  dragging: boolean;
  onOpen: () => void;
  onRename: (title: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onCopyToProgram: () => void;
  onAssignDay: () => void;
  onDragStart: (e: React.MouseEvent) => void;
}): React.JSX.Element {
  const { language } = useTranslation();
  const [title, setTitle] = useState(day.title);
  const [menuOpen, setMenuOpen] = useState(false);
  const exercises = [...(day.workout?.exercises ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  const cardioPlan = useMemo(
    () => (day.workout?.format === 'cardio' ? parseCardioPlan(day.workout.cardio_plan) : null),
    [day.workout?.format, day.workout?.cardio_plan],
  );

  return (
    <div
      className={`routine-row${dragging ? ' dragging' : ''}`}
      onClick={onOpen}
      onMouseDown={onDragStart}
      data-routine-index={index}
    >
      <div className="routine-row-head">
        <span className="routine-row-grip" aria-hidden>
          <GripIcon size={16} />
        </span>
        <input
          className="inline-input routine-row-title"
          value={title}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => title.trim() && title !== day.title && onRename(title.trim())}
        />
        {day.day_of_week !== null && (
          <span className="day-chip" style={{ flexShrink: 0 }}>{WEEKDAY_NAMES[day.day_of_week]}</span>
        )}
        <CardMenu
          open={menuOpen}
          onToggle={() => setMenuOpen((v) => !v)}
          items={[
            { label: 'Editar rutina', onClick: onOpen },
            { label: 'Duplicar rutina', onClick: onDuplicate },
            { label: 'Copiar rutina a programa', onClick: onCopyToProgram },
            { label: 'Asignar a un día', onClick: onAssignDay },
            { label: 'Eliminar rutina', onClick: onDelete, danger: true },
          ]}
        />
      </div>
      {cardioPlan ? (
        <div className="routine-row-cardio">
          <div className="muted" style={{ fontSize: 13 }}>{summarizeCardioPlan(cardioPlan)}</div>
          <CardioProfile plan={cardioPlan} height={36} />
          <CardioStepList nodes={cardioPlan.steps} sport={cardioPlan.sport} />
        </div>
      ) : exercises.length === 0 ? (
        <p className="muted" style={{ margin: '10px 0 0', fontSize: 13 }}>Sin ejercicios — abrí la rutina para agregarlos.</p>
      ) : day.workout?.format === 'interval' ? (
        <IntervalPreview items={exercises} language={language} />
      ) : (
        <div className="routine-row-ex">
          {exercises.map((we) => (
            <div key={we.id}><span className="n">{we.sets ?? 0}×</span> {we.exercise ? localizedExercise(we.exercise, language).name : 'Ejercicio'}</div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Etapas del programa. Con una sola no se muestran: alcanza con poder dividirlo. */
function PhaseBar({ phases, selected, onSelect, onAdd }: { phases: TrainingPhaseRow[]; selected: string | null; onSelect: (id: string) => void; onAdd: () => void }): React.JSX.Element {
  if (phases.length < 2) return <button type="button" className="link-blue phase-split" onClick={onAdd}><PlusIcon size={15} /> Dividir en etapas</button>;
  return (
    <div className="phase-tabs" role="tablist" aria-label="Etapas">
      {phases.map((phase) => (
        <button key={phase.id} type="button" role="tab" aria-selected={phase.id === selected} className={`phase-tab${phase.id === selected ? ' active' : ''}`} onClick={() => onSelect(phase.id)}>
          <span>{phase.name}</span>
          {phase.duration_weeks ? <small>{phase.duration_weeks} sem.</small> : null}
        </button>
      ))}
      <button type="button" className="phase-tab add" onClick={onAdd} aria-label="Agregar etapa"><PlusIcon size={15} /></button>
    </div>
  );
}

function PhaseFields({ phase, onSave, onDelete }: { phase: TrainingPhaseRow; onSave: (patch: Partial<Pick<TrainingPhaseRow, 'name' | 'description' | 'duration_weeks'>>) => void; onDelete: () => void }): React.JSX.Element {
  const [name, setName] = useState(phase.name);
  const [description, setDescription] = useState(phase.description ?? '');
  return (
    <div className="phase-fields">
      <div className="phase-fields-row">
        <label><span className="field-label">Nombre de la etapa</span>
          <input className="hevy-input" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => { if (name.trim() && name.trim() !== phase.name) onSave({ name: name.trim() }); }} />
        </label>
        <label><span className="field-label">Semanas</span>
          <input className="hevy-input" type="number" min={1} max={52} value={phase.duration_weeks ?? ''} placeholder="—" onChange={(e) => { const weeks = Math.round(Number(e.target.value)); if (weeks >= 1 && weeks <= 52) onSave({ duration_weeks: weeks }); }} />
        </label>
        <button type="button" className="btn ghost sm" onClick={onDelete}>Eliminar etapa</button>
      </div>
      <textarea className="hevy-input" rows={2} placeholder="Mensaje para el alumno al empezar la etapa" value={description} onChange={(e) => setDescription(e.target.value)} onBlur={() => { if (description !== (phase.description ?? '')) onSave({ description: description.trim() || null }); }} />
    </div>
  );
}

const PREVIEW_ROWS = 10;

/** Intervalos: cada circuito con sus vueltas. Las rutinas largas se cortan; completas se ven al abrirlas. */
function IntervalPreview({ items, language }: { items: NonNullable<DayWithWorkout['workout']>['exercises']; language: 'es' | 'en' }): React.JSX.Element {
  let left = PREVIEW_ROWS;
  return (
    <div className="routine-row-ex">
      <div className="muted" style={{ marginBottom: 4 }}>{intervalSummary(items)}</div>
      {intervalBlocks(items).map((block, index) => {
        const rows = block.items.slice(0, left);
        left -= rows.length;
        if (rows.length === 0) return null;
        return (
          <div key={index} className={block.rounds !== null ? 'interval-circuit' : undefined}>
            {block.rounds !== null && <div className="interval-rounds">{block.rounds} {block.rounds === 1 ? 'vuelta' : 'vueltas'}</div>}
            {rows.map((we) => <div key={we.id}><span className="n">{we.duration_seconds ?? 0}s</span> {we.kind === 'rest' ? 'Descanso' : we.exercise ? localizedExercise(we.exercise, language).name : 'Ejercicio'}</div>)}
          </div>
        );
      })}
      {items.length > PREVIEW_ROWS && <div className="muted">y {items.length - PREVIEW_ROWS} más</div>}
    </div>
  );
}
