import { useCallback, useEffect, useState } from 'react';
import type { GoalTemplateRow, GoalType } from '@reset-fitness/shared/types/database';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { DropletIcon, FootstepsIcon, PlateIcon } from '@/components/icons';

interface GoalRow {
  type: GoalType;
  label: string;
  unit: string;
  icon: React.ReactNode;
  platformDefault: GoalTemplateRow | null;
  own: GoalTemplateRow | null;
}

const EDITABLE_TYPES: { type: GoalType; label: string; unit: string; icon: React.ReactNode }[] = [
  { type: 'hydration', label: 'Agua diaria', unit: 'ml', icon: <DropletIcon size={18} /> },
  { type: 'steps', label: 'Pasos diarios', unit: 'pasos', icon: <FootstepsIcon size={18} /> },
  { type: 'meals', label: 'Comidas a registrar', unit: 'comidas', icon: <PlateIcon size={18} /> },
];

/** Metas globales del coach: valores por defecto (agua/pasos/comidas) para
 * TODOS sus alumnos actuales y futuros — sin tocar el catálogo de otros
 * coaches de la plataforma. Editar acá crea/actualiza una fila propia en
 * `goal_templates` (trainer_id = este coach); si un alumno tiene además una
 * personalización propia desde su ficha, esa sigue prevaleciendo por
 * encima de este default de equipo. */
export function GoalsAdminPage(): React.JSX.Element {
  const { profile: trainerProfile } = useAuth();
  const { showToast } = useToast();

  const [rows, setRows] = useState<GoalRow[]>([]);
  const [drafts, setDrafts] = useState<Record<GoalType, string>>({} as Record<GoalType, string>);
  const [enabled, setEnabled] = useState<Record<GoalType, boolean>>({} as Record<GoalType, boolean>);
  const [loading, setLoading] = useState(true);
  const [savingType, setSavingType] = useState<GoalType | null>(null);

  const load = useCallback(async () => {
    if (!trainerProfile?.id) return;
    setLoading(true);
    const { data } = await supabase
      .from('goal_templates')
      .select('*')
      .eq('is_active', true)
      .or(`trainer_id.eq.${trainerProfile.id},trainer_id.is.null`);
    const rowsData = (data as GoalTemplateRow[] | null) ?? [];

    const built = EDITABLE_TYPES.map(({ type, label, unit, icon }) => ({
      type, label, unit, icon,
      platformDefault: rowsData.find((r) => r.goal_type === type && r.trainer_id === null) ?? null,
      own: rowsData.find((r) => r.goal_type === type && r.trainer_id === trainerProfile.id) ?? null,
    }));
    setRows(built);
    setDrafts(
      Object.fromEntries(
        built.map((r) => {
          const disabled = r.own != null && r.own.target_value <= 0;
          const value = disabled
            ? String(r.platformDefault?.target_value ?? '')
            : String(r.own?.target_value ?? r.platformDefault?.target_value ?? '');
          return [r.type, value];
        }),
      ) as Record<GoalType, string>,
    );
    setEnabled(
      Object.fromEntries(
        built.map((r) => [r.type, !(r.own != null && r.own.target_value <= 0)]),
      ) as Record<GoalType, boolean>,
    );
    setLoading(false);
  }, [trainerProfile?.id]);

  useEffect(() => { void load(); }, [load]);

  const persist = useCallback(async (row: GoalRow, value: number): Promise<boolean> => {
    if (!trainerProfile?.id) return false;
    const payload = {
      trainer_id: trainerProfile.id,
      title: row.platformDefault?.title ?? row.label,
      goal_type: row.type,
      target_value: value,
      target_unit: row.platformDefault?.target_unit ?? 'boolean',
      icon: row.platformDefault?.icon ?? null,
      color: row.platformDefault?.color ?? null,
      is_active: true,
      sort_order: row.platformDefault?.sort_order ?? 0,
    };
    const { error } = row.own
      ? await supabase.from('goal_templates').update(payload).eq('id', row.own.id)
      : await supabase.from('goal_templates').insert(payload);
    return !error;
  }, [trainerProfile?.id]);

  const save = useCallback(async (row: GoalRow) => {
    const value = Number(drafts[row.type]);
    if (!value || value <= 0) {
      showToast('error', 'Ingresá un valor válido.');
      return;
    }
    setSavingType(row.type);
    const ok = await persist(row, value);
    setSavingType(null);
    if (!ok) {
      showToast('error', 'No pudimos guardar la meta.');
      return;
    }
    showToast('success', 'Meta global actualizada.');
    void load();
  }, [drafts, persist, showToast, load]);

  const toggleEnabled = useCallback(async (row: GoalRow) => {
    const willEnable = !enabled[row.type];
    setEnabled((prev) => ({ ...prev, [row.type]: willEnable }));
    setSavingType(row.type);
    const value = willEnable ? (Number(drafts[row.type]) || row.platformDefault?.target_value || 1) : 0;
    const ok = await persist(row, value);
    setSavingType(null);
    if (!ok) {
      setEnabled((prev) => ({ ...prev, [row.type]: !willEnable }));
      showToast('error', 'No pudimos actualizar la meta.');
      return;
    }
    showToast('success', willEnable ? 'Meta activada.' : 'Meta desactivada para tus alumnos.');
    void load();
  }, [enabled, drafts, persist, showToast, load]);

  const resetToDefault = useCallback(async (row: GoalRow) => {
    if (!row.own) return;
    setSavingType(row.type);
    const { error } = await supabase.from('goal_templates').delete().eq('id', row.own.id);
    setSavingType(null);
    if (error) {
      showToast('error', 'No pudimos restablecer la meta.');
      return;
    }
    showToast('success', 'Vuelve al valor de la plataforma.');
    void load();
  }, [showToast, load]);

  if (loading) {
    return (
      <div>
        <h1 className="page-title">Metas</h1>
        <div className="card"><p className="muted" style={{ margin: 0 }}>Cargando…</p></div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="page-title">Metas</h1>
      <p className="page-sub">
        Valores por defecto de agua, pasos y comidas para todos tus alumnos actuales y futuros. Un alumno con una
        personalización propia (desde su ficha) sigue viendo la suya por encima de esto.
      </p>

      <div className="card">
        <div className="goals-admin-grid">
          {rows.map((row) => {
            const customized = row.own != null && row.own.target_value > 0;
            const isEnabled = enabled[row.type];
            const dirty = isEnabled && drafts[row.type] !== String(
              row.own && row.own.target_value > 0 ? row.own.target_value : row.platformDefault?.target_value ?? '',
            );
            const saving = savingType === row.type;
            return (
              <div key={row.type} className={`goals-admin-cell${isEnabled ? '' : ' goals-admin-cell--off'}`}>
                <div className="goals-admin-cell-head">
                  <span className="goals-admin-icon">{row.icon}</span>
                  <span className="goals-admin-label">{row.label}</span>
                  {customized ? <span className="badge solid gray">Personalizado</span> : null}
                </div>
                <label className="goals-admin-switch-row">
                  <span className="goals-admin-switch-label">{isEnabled ? 'Activa' : 'Desactivada'}</span>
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
                <div className="goals-admin-input-row">
                  <input
                    type="number"
                    min={1}
                    disabled={!isEnabled}
                    className="goals-admin-input"
                    value={drafts[row.type] ?? ''}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [row.type]: e.target.value }))}
                    aria-label={row.label}
                  />
                  <span className="goals-admin-unit">{row.unit}</span>
                </div>
                <div className="goals-admin-actions">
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
        </div>
      </div>

      <style>{`
        .goals-admin-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; }
        .goals-admin-cell { border: 1px solid var(--border); border-radius: var(--radius); padding: 16px; display: flex; flex-direction: column; gap: 10px; transition: opacity 160ms; }
        .goals-admin-cell--off { opacity: 0.55; }
        .goals-admin-cell-head { display: flex; align-items: center; gap: 8px; }
        .goals-admin-icon { display: inline-flex; color: var(--text-secondary); flex-shrink: 0; }
        .goals-admin-label { font-size: 13.5px; font-weight: 650; flex: 1; }
        .goals-admin-switch-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; cursor: pointer; padding: 6px 0; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
        .goals-admin-switch-label { font-size: 11.5px; color: var(--text-tertiary); font-weight: 600; text-transform: uppercase; letter-spacing: 0.03em; }
        .goals-admin-input-row { display: flex; align-items: center; gap: 8px; border: 1.5px solid var(--border); border-radius: 10px; padding: 0 12px; height: 42px; }
        .goals-admin-input { flex: 1; min-width: 0; border: none; background: transparent; font-size: 17px; font-weight: 650; color: var(--text-primary); outline: none; font-variant-numeric: tabular-nums; }
        .goals-admin-input:disabled { color: var(--text-tertiary); }
        .goals-admin-unit { font-size: 12px; color: var(--text-tertiary); flex-shrink: 0; }
        .goals-admin-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

        /* Toggle (independiente de otras pantallas — este <style> no persiste entre rutas). */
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
