import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { describeCardioPlan, parseCardioPlan, summarizeCardioPlan } from '@reset-fitness/shared';
import type {
  ExerciseRow,
  ProgramPurchaseRow,
  ProgramRow,
  TrainingDayRow,
  WorkoutExerciseRow,
  WorkoutRow, TrainingPhaseRow,
} from '@reset-fitness/shared/types/database';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { useTranslation } from '@/hooks/useTranslation';
import { localizedExercise } from '@/lib/exerciseI18n';
import { CardMenu } from '@/components/CardMenu';
import { ProgramPickerModal } from '@/components/ProgramPickerModal';
import { ConfirmDialog } from '@/components/ui';
import { formatMoney } from '@/lib/planPricing';
import { intervalSummary } from '@/lib/intervalSummary';
import { addDaysIso as addDays, currentPhase, fmtEsAr as fmt, isCurrentProgram, parseIsoDateLocal, resolveActiveProgramKey, todayIso } from '@/lib/activeProgram';

type CatalogExercise = Pick<ExerciseRow, 'id' | 'name' | 'target_muscles' | 'metadata'>;
type WorkoutExerciseWithExercise = WorkoutExerciseRow & { exercise: CatalogExercise | null };
type DayWithWorkout = TrainingDayRow & {
  workout: (WorkoutRow & { exercises: WorkoutExerciseWithExercise[] }) | null;
};

/** Columna derecha del tab Entrenamiento (estilo Hevy): arriba la card del
 * programa ACTIVO con su detalle día por día y un menú de tres puntos
 * (Editar / Reemplazar / Copiar a mi biblioteca / Quitar); abajo la card de
 * "Programas anteriores". El programa activo se resuelve en vivo (misma
 * lógica que resolve_active_program_key en la base). */
export function ClientProgramPanel({ clientId }: { clientId: string }): React.JSX.Element {
  const { profile: trainerProfile } = useAuth();
  const { showToast } = useToast();
  const { language } = useTranslation();
  const navigate = useNavigate();

  const [templates, setTemplates] = useState<ProgramRow[]>([]);
  const [clientName, setClientName] = useState('');
  const [programs, setPrograms] = useState<ProgramRow[]>([]);
  const [purchases, setPurchases] = useState<ProgramPurchaseRow[]>([]);
  const [days, setDays] = useState<DayWithWorkout[]>([]);
  const [phaseLabel, setPhaseLabel] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [assigning, setAssigning] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<ProgramRow | null>(null);
  const [replaceTarget, setReplaceTarget] = useState<ProgramRow | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);
  const [unlimitedWarning, setUnlimitedWarning] = useState<ProgramRow | null>(null);

  const load = async () => {
    if (!trainerProfile?.id) return;
    setLoading(true);
    const [{ data: templateRows }, { data: clientRow }, { data: programRows }, { data: purchaseRows }] = await Promise.all([
      supabase.from('programs').select('*').eq('trainer_id', trainerProfile.id).is('client_id', null).order('name'),
      supabase.from('profiles').select('full_name').eq('id', clientId).maybeSingle(),
      supabase.from('programs').select('*').eq('client_id', clientId).eq('purchased', false).order('start_date', { ascending: true }),
      supabase.from('program_purchases').select('*').eq('user_id', clientId).neq('status', 'pending').order('created_at', { ascending: false }),
    ]);
    setTemplates((templateRows as ProgramRow[] | null) ?? []);
    setClientName((clientRow as { full_name: string | null } | null)?.full_name ?? '');
    setPrograms((programRows as ProgramRow[] | null) ?? []);
    setPurchases((purchaseRows as ProgramPurchaseRow[] | null) ?? []);
    setLoading(false);
  };

  useEffect(() => { void load(); }, [trainerProfile?.id, clientId]);

  const activeKey = useMemo(() => resolveActiveProgramKey(programs), [programs]);

  const { active, others } = useMemo(() => {
    const today = todayIso();
    let active: ProgramRow | null = null;
    const others: { program: ProgramRow; tag?: string }[] = [];
    for (const p of programs) {
      if (!active && !p.archived_at && p.program_key === activeKey) { active = p; continue; }
      let tag: string | undefined;
      if (p.archived_at) tag = undefined;
      else if (!p.start_date || !p.duration_weeks) tag = 'Sin fecha';
      else if (p.start_date > today) tag = 'Agendado';
      others.push({ program: p, tag });
    }
    // Agendados primero, después sin fecha, después los ya terminados.
    others.sort((a, b) => rank(a.tag) - rank(b.tag));
    return { active, others };
  }, [programs, activeKey]);

  // "Próximo programa" = el agendado a futuro más cercano (si existe).
  const upcoming = useMemo(
    () => others
      .filter((o) => o.tag === 'Agendado')
      .sort((a, b) => (a.program.start_date ?? '').localeCompare(b.program.start_date ?? ''))[0]?.program ?? null,
    [others],
  );
  // El historial NO incluye el próximo (que tiene su propia card).
  const history = useMemo(() => others.filter((o) => o.program.id !== upcoming?.id), [others, upcoming]);

  // Detalle día por día del programa activo.
  useEffect(() => {
    if (!active) { setDays([]); return; }
    void (async () => {
      const { data: phaseRows } = await supabase
        .from('training_phases').select('id, name, duration_weeks').eq('program_key', active.program_key).order('sort_order');
      const phases = (phaseRows as Pick<TrainingPhaseRow, 'id' | 'name' | 'duration_weeks'>[] | null) ?? [];
      const phase = currentPhase(phases, active.start_date);
      const phaseId = phase?.id;
      setPhaseLabel(phase && phases.length > 1 ? `${phase.name} (${phases.indexOf(phase) + 1} de ${phases.length})` : null);
      if (!phaseId) { setDays([]); return; }
      const { data: dayRows } = await supabase
        .from('training_days')
        .select('*, workout:workouts(*, exercises:workout_exercises(sort_order, *, exercise:exercises(id, name, target_muscles, metadata)))')
        .eq('phase_id', phaseId)
        .order('day_number');
      setDays(((dayRows ?? []) as unknown as DayWithWorkout[]).map((d) => ({
        ...d,
        workout: d.workout ? { ...d.workout, exercises: [...d.workout.exercises].sort((a, b) => a.sort_order - b.sort_order) } : null,
      })).sort((a, b) => (a.day_of_week ?? 7) - (b.day_of_week ?? 7)));
    })();
  // active identity changes when programs reload
  }, [active?.id]);

  const weekInfo = useMemo(() => {
    if (!active?.start_date || !active.duration_weeks) return null;
    const start = parseIsoDateLocal(active.start_date);
    const diffDays = Math.floor((Date.now() - start.getTime()) / 86400000);
    const week = Math.min(active.duration_weeks, Math.max(1, Math.floor(diffDays / 7) + 1));
    return `Semana ${week} de ${active.duration_weeks}`;
  }, [active]);

  // ── Acciones ──────────────────────────────────────────────────
  const assignProgram = async (program: ProgramRow, silent = false): Promise<string | null> => {
    if (assigning) return null;
    setAssigning(true);
    const cloneName = clientName ? `${program.name} · ${clientName}` : program.name;
    const { data: newId, error } = await supabase.rpc('clone_program', {
      p_program_id: program.id, p_new_name: cloneName, p_client_id: clientId,
    });
    setAssigning(false);
    if (error || !newId) { showToast('error', 'No pudimos asignar el programa.'); return null; }
    if (!silent) { showToast('success', 'Programa asignado.'); void load(); }
    return newId as string;
  };

  const deleteClientProgram = async (program: ProgramRow) => {
    const { data: phaseRows } = await supabase.from('training_phases').select('id').eq('program_key', program.program_key);
    const phaseIds = ((phaseRows as { id: string }[] | null) ?? []).map((p) => p.id);
    if (phaseIds.length > 0) {
      const { data: dayRows } = await supabase.from('training_days').select('id, workout_id').in('phase_id', phaseIds);
      const workoutIds = ((dayRows as { id: string; workout_id: string | null }[] | null) ?? [])
        .map((d) => d.workout_id).filter((id): id is string => !!id);
      if (workoutIds.length > 0) {
        await supabase.from('workout_exercises').delete().in('workout_id', workoutIds);
        await supabase.from('workouts').delete().in('id', workoutIds);
      }
      await supabase.from('training_days').delete().in('phase_id', phaseIds);
      await supabase.from('training_phases').delete().in('id', phaseIds);
    }
    await supabase.from('programs').delete().eq('id', program.id);
  };

  const confirmRemove = async () => {
    if (!removeTarget) return;
    await deleteClientProgram(removeTarget);
    setRemoveTarget(null);
    showToast('success', 'Programa quitado.');
    void load();
  };

  const copyToLibrary = async (program: ProgramRow) => {
    const { error } = await supabase.rpc('clone_program', {
      p_program_id: program.id, p_new_name: `${program.name} (copia)`, p_client_id: null,
    });
    showToast(error ? 'error' : 'success', error ? 'No pudimos copiar el programa.' : 'Programa copiado a "Mi biblioteca".');
  };

  const currentPrograms = useMemo(() => programs.filter((p) => isCurrentProgram(p)), [programs]);

  const doReplace = async (newTemplate: ProgramRow) => {
    if (!replaceTarget || replacing) return;
    const old = replaceTarget;
    setReplacing(true);
    const newId = await assignProgram(newTemplate, true);
    if (!newId) { setReplacing(false); return; }
    if (old.start_date && old.duration_weeks) {
      await supabase.from('programs').update({ start_date: old.start_date, duration_weeks: old.duration_weeks }).eq('id', newId);
    }
    await deleteClientProgram(old);
    setReplacing(false);
    setReplaceTarget(null);
    showToast('success', 'Programa reemplazado.');
    void load();
  };

  const closePicker = useCallback(() => { setReplaceTarget(null); setAssignOpen(false); }, []);

  const assignNew = (program: ProgramRow) => {
    setAssignOpen(false);
    if (!program.start_date && currentPrograms.length > 0) { setUnlimitedWarning(program); return; }
    void assignProgram(program);
  };

  const confirmUnlimitedAssign = async () => {
    if (!unlimitedWarning) return;
    const program = unlimitedWarning;
    setUnlimitedWarning(null);
    const ids = currentPrograms.map((p) => p.id);
    if (ids.length > 0) await supabase.from('programs').update({ archived_at: new Date().toISOString() }).in('id', ids);
    await assignProgram(program);
  };

  if (loading) return <div className="card"><p className="muted" style={{ margin: 0 }}>Cargando programa…</p></div>;

  return (
    <>
      {/* ── Card: Programa activo ── */}
      {active && (
        <ActiveCard
          program={active}
          weekInfo={[phaseLabel, weekInfo].filter(Boolean).join(' · ') || null}
          days={days}
          language={language}
          onEdit={() => navigate(`/programs/${active.id}`)}
          onReplace={() => setReplaceTarget(active)}
          onCopy={() => void copyToLibrary(active)}
          onRemove={() => setRemoveTarget(active)}
        />
      )}

      {!active && (
        <div className="card">
          <div className="section-title" style={{ marginBottom: 6 }}>Programa activo</div>
          <p className="muted" style={{ margin: '0 0 12px' }}>Este cliente no tiene un programa activo para hoy.</p>
          <button type="button" className="btn secondary sm" onClick={() => setAssignOpen(true)}>Asignar programa</button>
        </div>
      )}

      {/* ── Card: Próximo programa (sólo si hay uno agendado a futuro) ── */}
      {upcoming && (
        <div className="card" style={{ marginTop: 16 }}>
          <div className="section-title" style={{ marginBottom: 4 }}>Próximo programa</div>
          <p className="muted" style={{ margin: '0 0 8px', fontSize: 11.5 }}>Arranca cuando termine el actual.</p>
          <ProgramRowItem
            program={upcoming}
            tag="Agendado"
            onEdit={() => navigate(`/programs/${upcoming.id}`)}
            onReplace={() => setReplaceTarget(upcoming)}
            onCopy={() => void copyToLibrary(upcoming)}
            onRemove={() => setRemoveTarget(upcoming)}
          />
        </div>
      )}

      {/* ── Card: Historial de programas ── */}
      {history.length > 0 && (
        <div className="card" style={{ marginTop: 16 }}>
          <div className="section-title" style={{ marginBottom: 4 }}>Historial de programas</div>
          <p className="muted" style={{ margin: '0 0 8px', fontSize: 11.5 }}>No son el programa activo hoy — quedan acá para poder revisarlos.</p>
          {history.map(({ program, tag }) => (
            <ProgramRowItem
              key={program.id}
              program={program}
              tag={tag}
              onEdit={() => navigate(`/programs/${program.id}`)}
              onReplace={() => setReplaceTarget(program)}
              onCopy={() => void copyToLibrary(program)}
              onRemove={() => setRemoveTarget(program)}
            />
          ))}
        </div>
      )}

      {/* ── Card: Programas que consiguió en Explorar ── */}
      {purchases.length > 0 && (
        <div className="card" style={{ marginTop: 16 }}>
          <div className="section-title" style={{ marginBottom: 4 }}>De Explorar</div>
          <p className="muted" style={{ margin: '0 0 8px', fontSize: 11.5 }}>Los eligió en la app y los usa cuando quiere.</p>
          {purchases.map((p) => (
            <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '9px 0', borderBottom: '1px solid var(--border)' }}>
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{p.title}</span>
              <span className="muted" style={{ fontSize: 12.5, whiteSpace: 'nowrap' }}>
                {p.status === 'refunded' ? 'Reembolsado' : p.price_ars > 0 ? formatMoney(p.price_ars, 'es') : 'Gratis'} · {fmt(new Date(p.approved_at ?? p.created_at))}
              </span>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!removeTarget}
        title="Quitar programa"
        message={`¿Quitar "${removeTarget?.name}" de este cliente? Se borra esta copia del programa y sus rutinas (los días y ejercicios planificados). El historial de entrenamientos que el cliente ya completó NO se borra.`}
        confirmLabel="Quitar" cancelLabel="Cancelar" danger
        onCancel={() => setRemoveTarget(null)}
        onConfirm={() => void confirmRemove()}
      />

      <ConfirmDialog
        open={!!unlimitedWarning}
        title="Asignar programa sin fecha"
        message={`"${unlimitedWarning?.name}" queda ilimitado (sin fecha de fin). Como el cliente no puede tener más de un programa activo a la vez, esto archiva ${currentPrograms.length === 1 ? 'el programa vigente' : `los ${currentPrograms.length} programas vigentes`} y pasan a "Programas anteriores".`}
        confirmLabel="Asignar de todos modos" cancelLabel="Cancelar" danger
        onCancel={() => setUnlimitedWarning(null)}
        onConfirm={() => void confirmUnlimitedAssign()}
      />

      {(replaceTarget || assignOpen) && (
        <ProgramPickerModal
          templates={templates}
          title={replaceTarget ? 'Reemplazar programa' : 'Asignar programa'}
          subtitle={replaceTarget
            ? `Elegí el que va a reemplazar a "${replaceTarget.name}".${replaceTarget.start_date && replaceTarget.duration_weeks ? ' Mantiene la misma fecha de inicio y duración.' : ''}`
            : `Elegí un programa de tu biblioteca${clientName ? ` para ${clientName}` : ''}.`}
          warning={replaceTarget ? 'El programa anterior y sus rutinas se borran. Los entrenamientos que ya registró el cliente se conservan.' : undefined}
          confirmLabel={replaceTarget ? 'Reemplazar' : 'Asignar'}
          busyLabel={replaceTarget ? 'Reemplazando…' : 'Asignando…'}
          busy={assigning || replacing}
          onConfirm={(program) => (replaceTarget ? void doReplace(program) : assignNew(program))}
          onClose={closePicker}
        />
      )}
    </>
  );
}

const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/** Qué tiene cada día, en una línea: pasos de cardio o series × ejercicio. */
function describeDay(d: DayWithWorkout, language: 'es' | 'en'): string {
  const w = d.workout;
  if (!w) return 'Descanso';
  if (w.format === 'cardio') {
    const plan = parseCardioPlan(w.cardio_plan);
    return plan && plan.steps.length > 0 ? `${plan.steps.length > 1 ? `${summarizeCardioPlan(plan)}: ` : ''}${describeCardioPlan(plan).join(' → ')}` : 'Sesión sin pasos todavía';
  }
  const items = w.exercises.filter((we) => we.kind !== 'rest');
  if (items.length === 0) return 'Rutina sin ejercicios todavía';
  const nameOf = (we: (typeof items)[number]) => (we.exercise ? localizedExercise(we.exercise, language).name : 'Ejercicio');
  if (w.format !== 'interval') return items.map((we) => `${we.sets ?? 1} × ${nameOf(we)}`).join(', ');
  const names = [...new Set(items.map(nameOf))];
  return `${intervalSummary(w.exercises)}: ${names.slice(0, 8).join(', ')}${names.length > 8 ? ` y ${names.length - 8} más` : ''}`;
}

function rank(tag?: string): number {
  if (tag === 'Agendado') return 0;
  if (tag === 'Sin fecha') return 1;
  return 2;
}

// ── Card del programa activo (nombre + semana + kebab + días) ──
function ActiveCard({
  program, weekInfo, days, language, onEdit, onReplace, onCopy, onRemove,
}: {
  program: ProgramRow;
  weekInfo: string | null;
  days: DayWithWorkout[];
  language: 'es' | 'en';
  onEdit: () => void; onReplace: () => void; onCopy: () => void; onRemove: () => void;
}): React.JSX.Element {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="card apd-card">
      <div className="apd-head">
        <button type="button" className="apd-title-btn" onClick={onEdit}>{program.name}</button>
        <div className="apd-head-right">
          {weekInfo && <span className="apd-week">{weekInfo}</span>}
          <CardMenu
            open={menuOpen}
            onToggle={() => setMenuOpen((v) => !v)}
            items={[
              { label: 'Editar', onClick: onEdit },
              { label: 'Reemplazar programa', onClick: onReplace },
              { label: 'Copiar a mi biblioteca', onClick: onCopy },
              { label: 'Quitar programa', onClick: onRemove, danger: true },
            ]}
          />
        </div>
      </div>

      {days.length === 0 ? (
        <p className="muted" style={{ margin: '12px 0 0' }}>Este programa todavía no tiene rutinas.</p>
      ) : (
        <div className="apd-days">
          {days.map((d) => (
            <div key={d.id} className="apd-day">
              <div className="apd-day-name">{d.day_of_week != null ? WEEKDAYS[d.day_of_week] : `Día ${d.day_number}`}{d.title ? ` - ${d.title}` : ''}</div>
              <p className="apd-day-exs">{describeDay(d, language)}</p>
            </div>
          ))}
        </div>
      )}

      <style>{`
        .apd-card { padding: 0; overflow: hidden; }
        .apd-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 16px 18px; border-bottom: 1px solid var(--border); }
        .apd-title-btn { background: none; border: none; padding: 0; font-size: 15px; font-weight: 700; color: var(--text-primary); cursor: pointer; text-align: left; letter-spacing: -0.01em; }
        .apd-title-btn:hover { color: var(--accent-text); }
        .apd-head-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
        .apd-week { font-size: 12.5px; color: var(--text-tertiary); white-space: nowrap; }
        .apd-days { max-height: 460px; overflow-y: auto; padding: 4px 18px 14px; }
        .apd-day { padding: 12px 0; border-bottom: 1px solid var(--border); }
        .apd-day:last-child { border-bottom: none; }
        .apd-day-name { font-weight: 700; font-size: 13.5px; margin-bottom: 4px; }
        .apd-day-exs { margin: 0; font-size: 12.5px; line-height: 1.6; color: var(--text-tertiary); }
      `}</style>
    </div>
  );
}

// ── Fila de "Programas anteriores" ──
function ProgramRowItem({
  program, tag, onEdit, onReplace, onCopy, onRemove,
}: {
  program: ProgramRow;
  tag?: string;
  onEdit: () => void; onReplace: () => void; onCopy: () => void; onRemove: () => void;
}): React.JSX.Element {
  const [menuOpen, setMenuOpen] = useState(false);
  const dateRange = program.start_date && program.duration_weeks
    ? `${fmt(parseIsoDateLocal(program.start_date))} – ${fmt(addDays(program.start_date, program.duration_weeks * 7 - 1))}`
    : null;
  return (
    <div
      role="button" tabIndex={0} onClick={onEdit}
      onKeyDown={(e) => { if (e.key === 'Enter') onEdit(); }}
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '9px 0', borderBottom: '1px solid var(--border)', cursor: 'pointer' }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontWeight: 650, fontSize: 13.5 }}>{program.name}</span>
          {tag && (
            <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.03em', color: 'var(--text-tertiary)' }}>{tag}</span>
          )}
        </div>
        <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{dateRange ?? 'Sin fecha — ilimitado'}</div>
      </div>
      <CardMenu
        open={menuOpen}
        onToggle={() => setMenuOpen((v) => !v)}
        items={[
          { label: 'Editar', onClick: onEdit },
          { label: 'Reemplazar programa', onClick: onReplace },
          { label: 'Copiar a mi biblioteca', onClick: onCopy },
          { label: 'Quitar programa', onClick: onRemove, danger: true },
        ]}
      />
    </div>
  );
}
