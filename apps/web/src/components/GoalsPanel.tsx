import { useCallback, useEffect, useState } from 'react';
import type { GoalAssignmentRow, GoalTemplateRow, GoalType } from '@reset-fitness/shared/types/database';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { DropletIcon, FootstepsIcon, PlateIcon, PlusIcon, StarIcon } from '@/components/icons';

const FAR_FUTURE_DATE = '2099-12-31';

interface GoalRow {
  type: GoalType;
  label: string;
  unit: string;
  icon: React.ReactNode;
  /** Template propio del coach para este tipo, si existe (prevalece sobre el de plataforma). */
  ownTemplate: GoalTemplateRow | null;
  platformTemplate: GoalTemplateRow | null;
  assignment: GoalAssignmentRow | null;
}

const EDITABLE_TYPES: { type: GoalType; label: string; unit: string; icon: React.ReactNode }[] = [
  { type: 'hydration', label: 'Agua diaria', unit: 'ml', icon: <DropletIcon size={18} /> },
  { type: 'steps', label: 'Pasos diarios', unit: 'pasos', icon: <FootstepsIcon size={18} /> },
  { type: 'meals', label: 'Comidas a registrar', unit: 'comidas', icon: <PlateIcon size={18} /> },
];

function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Metas diarias del alumno (agua, pasos, comidas) editables desde el panel
 * del entrenador, más metas personalizadas libres. Actúa sobre
 * `goal_assignments`: al guardar, crea o actualiza una asignación activa sin
 * fecha de fin práctica; al restablecer, la desactiva y el alumno vuelve al
 * valor default (propio del coach si tiene uno, o el de la plataforma). Un
 * target en 0 = meta deshabilitada (no aparece en el día del alumno).
 * Después de cada cambio se sincroniza el día de HOY del alumno vía RPC,
 * porque si ya estaba generado en su celular no se actualiza solo. */
export function GoalsPanel({ clientId }: { clientId: string }): React.JSX.Element {
  const { profile: trainerProfile } = useAuth();
  const { showToast } = useToast();

  const [rows, setRows] = useState<GoalRow[]>([]);
  const [customGoals, setCustomGoals] = useState<GoalAssignmentRow[]>([]);
  const [drafts, setDrafts] = useState<Record<GoalType, string>>({} as Record<GoalType, string>);
  const [enabled, setEnabled] = useState<Record<GoalType, boolean>>({} as Record<GoalType, boolean>);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    if (!trainerProfile?.id) return;
    setLoading(true);
    const today = todayIso();
    const [{ data: templateRows }, { data: assignmentRows }] = await Promise.all([
      supabase
        .from('goal_templates')
        .select('*')
        .eq('is_active', true)
        .or(`trainer_id.eq.${trainerProfile.id},trainer_id.is.null`),
      supabase
        .from('goal_assignments')
        .select('*')
        .eq('user_id', clientId)
        .eq('is_active', true)
        .lte('start_date', today)
        .gte('end_date', today),
    ]);
    const templates = (templateRows as GoalTemplateRow[] | null) ?? [];
    const assignments = (assignmentRows as GoalAssignmentRow[] | null) ?? [];

    const built = EDITABLE_TYPES.map(({ type, label, unit, icon }) => ({
      type,
      label,
      unit,
      icon,
      ownTemplate: templates.find((t) => t.goal_type === type && t.trainer_id === trainerProfile.id) ?? null,
      platformTemplate: templates.find((t) => t.goal_type === type && t.trainer_id === null) ?? null,
      assignment: assignments.find((a) => a.goal_type === type) ?? null,
    }));
    setRows(built);
    setDrafts(
      Object.fromEntries(
        built.map((r) => {
          const disabled = r.assignment != null && r.assignment.target_value <= 0;
          const fallback = r.ownTemplate?.target_value ?? r.platformTemplate?.target_value;
          const value = disabled ? String(fallback ?? '') : String(r.assignment?.target_value ?? fallback ?? '');
          return [r.type, value];
        }),
      ) as Record<GoalType, string>,
    );
    setEnabled(
      Object.fromEntries(
        built.map((r) => [r.type, !(r.assignment != null && r.assignment.target_value <= 0)]),
      ) as Record<GoalType, boolean>,
    );
    setCustomGoals(assignments.filter((a) => a.goal_type === 'custom'));
    setLoading(false);
  }, [clientId, trainerProfile?.id]);

  useEffect(() => { void load(); }, [load]);

  const persist = useCallback(async (row: GoalRow, value: number) => {
    if (!trainerProfile?.id) return false;
    const template = row.ownTemplate ?? row.platformTemplate;
    const payload = {
      user_id: clientId,
      assigned_by: trainerProfile.id,
      template_id: template?.id ?? null,
      title: template?.title ?? row.label,
      goal_type: row.type,
      target_value: value,
      target_unit: template?.target_unit ?? 'boolean',
      icon: template?.icon ?? null,
      color: template?.color ?? null,
      start_date: row.assignment?.start_date ?? todayIso(),
      end_date: FAR_FUTURE_DATE,
      is_active: true,
    };
    const { error } = row.assignment
      ? await supabase.from('goal_assignments').update(payload).eq('id', row.assignment.id)
      : await supabase.from('goal_assignments').insert(payload);
    if (error) return false;
    const { error: syncError } = await supabase.rpc('trainer_sync_client_goal', {
      p_user_id: clientId,
      p_goal_type: row.type,
      p_date: todayIso(),
    });
    return !syncError;
  }, [clientId, trainerProfile?.id]);

  const save = useCallback(async (row: GoalRow) => {
    const value = Number(drafts[row.type]);
    if (!value || value <= 0) {
      showToast('error', 'Ingresá un valor válido.');
      return;
    }
    setSavingKey(row.type);
    const ok = await persist(row, value);
    setSavingKey(null);
    if (!ok) {
      showToast('error', 'No pudimos guardar la meta.');
      return;
    }
    showToast('success', 'Meta actualizada.');
    void load();
  }, [drafts, persist, showToast, load]);

  const toggleEnabled = useCallback(async (row: GoalRow) => {
    const willEnable = !enabled[row.type];
    setEnabled((prev) => ({ ...prev, [row.type]: willEnable }));
    setSavingKey(row.type);
    const fallback = row.ownTemplate?.target_value ?? row.platformTemplate?.target_value ?? 1;
    const value = willEnable ? (Number(drafts[row.type]) || fallback) : 0;
    const ok = await persist(row, value);
    setSavingKey(null);
    if (!ok) {
      setEnabled((prev) => ({ ...prev, [row.type]: !willEnable }));
      showToast('error', 'No pudimos actualizar la meta.');
      return;
    }
    showToast('success', willEnable ? 'Meta activada.' : 'Meta desactivada — no aparece en el día del alumno.');
    void load();
  }, [enabled, drafts, persist, showToast, load]);

  const resetToDefault = useCallback(async (row: GoalRow) => {
    if (!row.assignment) return;
    setSavingKey(row.type);
    const { error } = await supabase
      .from('goal_assignments')
      .update({ is_active: false })
      .eq('id', row.assignment.id);
    if (error) {
      setSavingKey(null);
      showToast('error', 'No pudimos restablecer la meta.');
      return;
    }
    const { error: syncError } = await supabase.rpc('trainer_sync_client_goal', {
      p_user_id: clientId,
      p_goal_type: row.type,
      p_date: todayIso(),
    });
    setSavingKey(null);
    if (syncError) {
      showToast('error', 'No pudimos sincronizar el día de hoy del alumno.');
      return;
    }
    showToast('success', 'Vuelve al valor predeterminado.');
    void load();
  }, [clientId, showToast, load]);

  const addCustomGoal = useCallback(async () => {
    if (!trainerProfile?.id) return;
    const title = newTitle.trim();
    if (!title) return;
    setAdding(true);
    const { data, error } = await supabase
      .from('goal_assignments')
      .insert({
        user_id: clientId,
        assigned_by: trainerProfile.id,
        template_id: null,
        title,
        goal_type: 'custom',
        target_value: 1,
        target_unit: 'boolean',
        start_date: todayIso(),
        end_date: FAR_FUTURE_DATE,
        is_active: true,
      })
      .select()
      .single();
    if (error || !data) {
      setAdding(false);
      showToast('error', 'No pudimos crear la meta.');
      return;
    }
    const { error: syncError } = await supabase.rpc('trainer_sync_custom_goal', {
      p_assignment_id: data.id,
      p_date: todayIso(),
    });
    setAdding(false);
    if (syncError) {
      showToast('error', 'No pudimos sincronizar el día de hoy del alumno.');
      return;
    }
    showToast('success', 'Meta personalizada creada.');
    setAddOpen(false);
    setNewTitle('');
    void load();
  }, [clientId, trainerProfile?.id, newTitle, showToast, load]);

  const toggleCustomGoal = useCallback(async (goal: GoalAssignmentRow) => {
    const willEnable = goal.target_value <= 0;
    setSavingKey(goal.id);
    const { error } = await supabase
      .from('goal_assignments')
      .update({ target_value: willEnable ? 1 : 0 })
      .eq('id', goal.id);
    if (error) {
      setSavingKey(null);
      showToast('error', 'No pudimos actualizar la meta.');
      return;
    }
    const { error: syncError } = await supabase.rpc('trainer_sync_custom_goal', {
      p_assignment_id: goal.id,
      p_date: todayIso(),
    });
    setSavingKey(null);
    if (syncError) {
      showToast('error', 'No pudimos sincronizar el día de hoy del alumno.');
      return;
    }
    showToast('success', willEnable ? 'Meta activada.' : 'Meta desactivada.');
    void load();
  }, [showToast, load]);

  const deleteCustomGoal = useCallback(async (goal: GoalAssignmentRow) => {
    setSavingKey(goal.id);
    const { error } = await supabase.from('goal_assignments').delete().eq('id', goal.id);
    if (error) {
      setSavingKey(null);
      showToast('error', 'No pudimos eliminar la meta.');
      return;
    }
    const { error: syncError } = await supabase.rpc('trainer_sync_custom_goal', {
      p_assignment_id: goal.id,
      p_date: todayIso(),
    });
    setSavingKey(null);
    // syncError es esperable acá (la asignación ya no existe) — igual sacamos del día por las dudas.
    void syncError;
    showToast('success', 'Meta eliminada.');
    void load();
  }, [showToast, load]);

  if (loading) {
    return <div className="card"><p className="muted" style={{ margin: 0 }}>Cargando metas…</p></div>;
  }

  return (
    <div className="card">
      <div className="section-title" style={{ marginBottom: 4 }}>Metas diarias</div>
      <p className="muted" style={{ margin: '0 0 18px', fontSize: 12.5 }}>
        Se aplican todos los días desde hoy hasta que las cambies. Lo que no personalices sigue con el valor por defecto.
        El día de hoy del alumno se actualiza al instante.
      </p>
      <div className="goals-panel-grid">
        {rows.map((row) => {
          const isEnabled = enabled[row.type];
          const fallback = row.ownTemplate?.target_value ?? row.platformTemplate?.target_value;
          // "Personalizado" solo si el valor asignado a ESTE alumno difiere del
          // default vigente (propio del coach o de plataforma) — si coinciden,
          // no hay nada realmente personalizado que mostrar ni restablecer.
          const customized = row.assignment != null && row.assignment.target_value > 0
            && row.assignment.target_value !== fallback;
          const dirty = isEnabled && drafts[row.type] !== String(
            row.assignment && row.assignment.target_value > 0 ? row.assignment.target_value : fallback ?? '',
          );
          const saving = savingKey === row.type;
          return (
            <div key={row.type} className={`goals-panel-cell${isEnabled ? '' : ' goals-panel-cell--off'}`}>
              <div className="goals-panel-cell-head">
                <span className="goals-panel-icon">{row.icon}</span>
                <span className="goals-panel-label">{row.label}</span>
                {customized ? <span className="badge solid gray">Personalizado</span> : null}
              </div>
              <label className="goals-panel-switch-row">
                <span className="goals-panel-switch-label">{isEnabled ? 'Activa' : 'Desactivada'}</span>
                <span className={`toggle-switch${saving ? ' saving' : ''}`}>
                  <input
                    type="checkbox"
                    checked={isEnabled}
                    disabled={saving}
                    onChange={() => void toggleEnabled(row)}
                    aria-label={`${row.label} activa`}
                  />
                  <span className="toggle-track">
                    <span className="toggle-thumb" />
                  </span>
                </span>
              </label>
              <div className="goals-panel-input-row">
                <input
                  type="number"
                  min={1}
                  disabled={!isEnabled}
                  className="goals-panel-input"
                  value={drafts[row.type] ?? ''}
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [row.type]: e.target.value }))}
                  aria-label={row.label}
                />
                <span className="goals-panel-unit">{row.unit}</span>
              </div>
              <div className="goals-panel-actions">
                <button
                  type="button"
                  className="btn sm"
                  disabled={!dirty || saving || !isEnabled}
                  onClick={() => void save(row)}
                >
                  {saving ? '…' : 'Guardar'}
                </button>
                {customized ? (
                  <button
                    type="button"
                    className="btn secondary sm"
                    disabled={saving}
                    onClick={() => void resetToDefault(row)}
                  >
                    Restablecer
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}

        {customGoals.map((goal) => {
          const isEnabled = goal.target_value > 0;
          const saving = savingKey === goal.id;
          return (
            <div key={goal.id} className={`goals-panel-cell${isEnabled ? '' : ' goals-panel-cell--off'}`}>
              <div className="goals-panel-cell-head">
                <span className="goals-panel-icon"><StarIcon size={18} /></span>
                <span className="goals-panel-label">{goal.title}</span>
                <span className="badge solid gray">Personalizado</span>
              </div>
              <label className="goals-panel-switch-row">
                <span className="goals-panel-switch-label">{isEnabled ? 'Activa' : 'Desactivada'}</span>
                <span className={`toggle-switch${saving ? ' saving' : ''}`}>
                  <input
                    type="checkbox"
                    checked={isEnabled}
                    disabled={saving}
                    onChange={() => void toggleCustomGoal(goal)}
                    aria-label={`${goal.title} activa`}
                  />
                  <span className="toggle-track">
                    <span className="toggle-thumb" />
                  </span>
                </span>
              </label>
              <p className="muted" style={{ fontSize: 12, margin: '4px 0 0' }}>
                El alumno la tilda a mano en "Metas de hoy".
              </p>
              <div className="goals-panel-actions">
                <button
                  type="button"
                  className="btn danger-outline sm"
                  disabled={saving}
                  onClick={() => void deleteCustomGoal(goal)}
                >
                  {saving ? '…' : 'Eliminar'}
                </button>
              </div>
            </div>
          );
        })}

        {addOpen ? (
          <div className="goals-panel-cell goals-panel-add-form">
            <div className="goals-panel-cell-head">
              <span className="goals-panel-icon"><StarIcon size={18} /></span>
              <span className="goals-panel-label">Nueva meta</span>
            </div>
            <input
              autoFocus
              type="text"
              className="goals-panel-add-input"
              placeholder="Ej: Estirar 10 minutos"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void addCustomGoal(); if (e.key === 'Escape') setAddOpen(false); }}
            />
            <div className="goals-panel-actions">
              <button type="button" className="btn secondary sm" onClick={() => { setAddOpen(false); setNewTitle(''); }}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn sm"
                disabled={!newTitle.trim() || adding}
                onClick={() => void addCustomGoal()}
              >
                {adding ? '…' : 'Crear'}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="goals-panel-cell goals-panel-add-tile" onClick={() => setAddOpen(true)}>
            <PlusIcon size={20} />
            <span>Agregar meta</span>
          </button>
        )}
      </div>

      <style>{`
        .goals-panel-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; }
        .goals-panel-cell { border: 1px solid var(--border); border-radius: var(--radius); padding: 16px; display: flex; flex-direction: column; gap: 10px; transition: opacity 160ms; }
        .goals-panel-cell--off { opacity: 0.55; }
        .goals-panel-cell-head { display: flex; align-items: center; gap: 8px; }
        .goals-panel-icon { display: inline-flex; color: var(--text-secondary); flex-shrink: 0; }
        .goals-panel-label { font-size: 13.5px; font-weight: 650; flex: 1; }
        .goals-panel-switch-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; cursor: pointer; padding: 6px 0; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
        .goals-panel-switch-label { font-size: 11.5px; color: var(--text-tertiary); font-weight: 600; text-transform: uppercase; letter-spacing: 0.03em; }
        .goals-panel-input-row { display: flex; align-items: center; gap: 8px; border: 1.5px solid var(--border); border-radius: 10px; padding: 0 12px; height: 42px; }
        .goals-panel-input { flex: 1; min-width: 0; border: none; background: transparent; font-size: 17px; font-weight: 650; color: var(--text-primary); outline: none; font-variant-numeric: tabular-nums; }
        .goals-panel-input:disabled { color: var(--text-tertiary); }
        .goals-panel-unit { font-size: 12px; color: var(--text-tertiary); flex-shrink: 0; }
        .goals-panel-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .goals-panel-add-tile {
          display: flex; flex-direction: column; align-items: center; justify-content: center;
          gap: 8px; border: 1.5px dashed var(--border-strong); background: none;
          color: var(--text-tertiary); cursor: pointer; font-size: 13px; font-weight: 600;
          min-height: 140px; border-radius: var(--radius);
        }
        .goals-panel-add-tile:hover { color: var(--text-primary); border-color: var(--text-tertiary); }
        .goals-panel-add-form { justify-content: flex-start; }
        .goals-panel-add-input {
          width: 100%; padding: 9px 10px; border-radius: var(--radius-sm);
          border: 1px solid var(--border-strong); background: var(--surface);
          color: var(--text-primary); font-size: 14px;
        }

        /* Toggle (independiente de otras pantallas — este <style> no persiste entre páginas). */
        .toggle-switch { position: relative; display: inline-flex; cursor: pointer; flex-shrink: 0; }
        .toggle-switch input { position: absolute; opacity: 0; width: 0; height: 0; }
        .toggle-track {
          width: 36px; height: 20px; border-radius: 10px;
          background: #e2e8f0;
          border: 1.5px solid #cbd5e1;
          transition: background 180ms, border-color 180ms;
          display: flex; align-items: center; padding: 2px;
          box-sizing: border-box;
        }
        .toggle-switch input:checked ~ .toggle-track {
          background: #22c55e;
          border-color: #16a34a;
        }
        .toggle-thumb {
          width: 14px; height: 14px; border-radius: 50%; background: #94a3b8;
          box-shadow: 0 1px 3px rgba(0,0,0,.2); transition: transform 180ms, background 180ms;
          flex-shrink: 0;
        }
        .toggle-switch input:checked ~ .toggle-track .toggle-thumb {
          transform: translateX(16px);
          background: #fff;
        }
        .toggle-switch.saving { opacity: .4; pointer-events: none; }
      `}</style>
    </div>
  );
}
