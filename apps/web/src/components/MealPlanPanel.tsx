import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  formatMacroAmount,
  formatServingLabel,
  macrosForServing,
  parseMacroAmount,
  parsePortionAmount,
  planFoodsLine,
  planFoodTotals,
  planForDate,
  planWeekday,
  PLAN_MEAL_ORDER,
  sanitizeMacroInput,
  sanitizePortionInput,
  servingUnitShort,
  sortPlan,
  type MealLogRow,
  type MealPlanFood,
  type MealPlanItemRow,
  type MealType,
  type ServingUnit,
  type TrainerFoodRow,
} from '@reset-fitness/shared';
import { getFoodIconUrl } from '@reset-fitness/shared/nutrition/foodIconAssets';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/useToast';
import { CheckIcon, PlateIcon, PlusIcon, TrashIcon } from '@/components/icons';
import { ConfirmDialog, EmptyState, ErrorState, LoadingRows } from '@/components/ui';

export const MEAL_LABEL: Record<MealType, string> = { PRE: 'Pre entreno', DES: 'Desayuno', ALM: 'Almuerzo', MER: 'Merienda', CEN: 'Cena', COL: 'Colación' };
const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const LOOKBACK_DAYS = 7;

const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return isoOf(d);
}

type PlanLog = Pick<MealLogRow, 'plan_meal_id' | 'date'>;
type MacroKey = 'kcal' | 'protein' | 'carbs' | 'fat';
const MACROS: { key: MacroKey; label: string }[] = [
  { key: 'kcal', label: 'Kcal' }, { key: 'protein', label: 'Prot. (g)' }, { key: 'carbs', label: 'Carb. (g)' }, { key: 'fat', label: 'Grasa (g)' },
];

interface DraftFood {
  key: number;
  name: string;
  amount: string;
  unit: ServingUnit;
  icon_key: string | null;
  trainer_food_id: string | null;
  /** Valores por cada gramo, ml o unidad. null = alimento escrito a mano, sin valores. */
  per: Record<MacroKey, number> | null;
}

let nextKey = 1;

function toDraft(food: MealPlanFood): DraftFood {
  const amount = food.amount ?? 0;
  return {
    key: nextKey++,
    name: food.name,
    amount: amount ? formatMacroAmount(amount) : '',
    unit: food.unit ?? 'g',
    icon_key: food.icon_key ?? null,
    trainer_food_id: food.trainer_food_id ?? null,
    per: amount && food.kcal != null
      ? { kcal: food.kcal / amount, protein: (food.protein ?? 0) / amount, carbs: (food.carbs ?? 0) / amount, fat: (food.fat ?? 0) / amount }
      : null,
  };
}

function fromCatalog(food: TrainerFoodRow): DraftFood {
  const amount = food.default_serving_grams || (food.serving_unit === 'unit' ? 1 : 100);
  const stored = { kcal: food.kcal_100g, protein: food.protein_g_100g, carbs: food.carbs_g_100g, fat: food.fat_g_100g };
  const base = food.serving_unit === 'unit' ? 1 : 100;
  const totals = macrosForServing(stored, base, food.serving_unit);
  return {
    key: nextKey++,
    name: food.brand && !/^gen[eé]rico$/i.test(food.brand.trim()) ? `${food.name} (${food.brand})` : food.name,
    amount: formatMacroAmount(amount),
    unit: food.serving_unit,
    icon_key: food.icon_key,
    trainer_food_id: food.id,
    per: food.kcal_100g == null ? null : { kcal: totals.kcal / base, protein: totals.protein / base, carbs: totals.carbs / base, fat: totals.fat / base },
  };
}

function toFood(draft: DraftFood): MealPlanFood {
  const amount = parsePortionAmount(draft.amount, draft.unit);
  const value = (key: MacroKey) => (draft.per && amount ? Math.round(draft.per[key] * amount * 10) / 10 : null);
  return {
    name: draft.name.trim(),
    amount: amount || null,
    unit: draft.unit,
    icon_key: draft.icon_key,
    trainer_food_id: draft.trainer_food_id,
    kcal: value('kcal'), protein: value('protein'), carbs: value('carbs'), fat: value('fat'),
  };
}

function MealEditor({ clientId, item, order, onClose, onSaved }: {
  clientId: string;
  item: MealPlanItemRow | null;
  order: number;
  onClose: () => void;
  onSaved: () => void;
}): React.JSX.Element {
  const { showToast } = useToast();
  const [mealType, setMealType] = useState<MealType>(item?.meal_type ?? 'DES');
  const [title, setTitle] = useState(item?.title ?? '');
  const [notes, setNotes] = useState(item?.notes ?? '');
  const [days, setDays] = useState<number[]>(item?.days ?? []);
  const [foods, setFoods] = useState<DraftFood[]>(() => (item?.foods ?? []).map(toDraft));
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<TrainerFoodRow[]>([]);
  const [saving, setSaving] = useState(false);
  // null = los valores salen de sumar los alimentos.
  const [manual, setManual] = useState<Record<MacroKey, string> | null>(() => {
    if (!item || item.energy_kcal == null) return null;
    const sum = planFoodTotals(item.foods);
    if (sum.kcal === item.energy_kcal && sum.protein === item.protein_g && sum.carbs === item.carbs_g && sum.fat === item.fat_g) return null;
    return { kcal: formatMacroAmount(item.energy_kcal), protein: formatMacroAmount(item.protein_g), carbs: formatMacroAmount(item.carbs_g), fat: formatMacroAmount(item.fat_g) };
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const search = query.trim();
  useEffect(() => {
    if (search.length < 2) { setResults([]); return; }
    let live = true;
    const timer = setTimeout(() => {
      const pattern = `%${search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      void supabase.from('trainer_foods').select('*').eq('active', true).ilike('name', pattern).order('name').limit(8)
        .then(({ data }) => { if (live) setResults((data as TrainerFoodRow[] | null) ?? []); });
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [search]);

  const plain = foods.filter((f) => f.name.trim()).map(toFood);
  const sum = planFoodTotals(plain);
  const hasSum = plain.some((f) => f.kcal != null);
  const shown = (key: MacroKey) => (manual ? manual[key] : hasSum ? formatMacroAmount(sum[key]) : '');

  const addFood = (food: DraftFood) => { setFoods((list) => [...list, food]); setQuery(''); setResults([]); };
  const patchFood = (key: number, patch: Partial<DraftFood>) => setFoods((list) => list.map((f) => (f.key === key ? { ...f, ...patch } : f)));
  const addTyped = () => {
    if (!search) return;
    addFood({ key: nextKey++, name: search, amount: '', unit: 'g', icon_key: null, trainer_food_id: null, per: null });
  };
  const toggleDay = (day: number) => setDays((list) => (list.includes(day) ? list.filter((d) => d !== day) : [...list, day].sort()));

  const save = async () => {
    // El nombre se puede dejar vacío si ya hay alimentos.
    const name = (title.trim() || plain.map((f) => f.name).join(', ')).slice(0, 120);
    if (!name) { showToast('error', 'Ponele un nombre o agregá un alimento.'); return; }
    setSaving(true);
    const value = (key: MacroKey) => (manual ? parseMacroAmount(manual[key]) : hasSum ? sum[key] : null);
    const payload = {
      meal_type: mealType,
      title: name,
      notes: notes.trim() || null,
      foods: plain,
      days: days.length === 7 ? [] : days,
      energy_kcal: value('kcal'),
      protein_g: value('protein'),
      carbs_g: value('carbs'),
      fat_g: value('fat'),
    };
    const { data, error } = item
      ? await supabase.from('meal_plan_items').update(payload).eq('id', item.id).select('id')
      : await supabase.from('meal_plan_items').insert({ ...payload, client_id: clientId, sort_order: order }).select('id');
    setSaving(false);
    if (error || !data?.length) { showToast('error', 'No pudimos guardar la comida.'); return; }
    showToast('success', item ? 'Comida actualizada.' : 'Comida agregada al plan.');
    onSaved();
  };

  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal food-form-modal card" role="dialog" aria-modal="true" aria-label={item ? 'Editar comida' : 'Agregar comida'} onClick={(e) => e.stopPropagation()}>
        <div className="food-form-header"><h2>{item ? 'Editar comida' : 'Agregar comida'}</h2></div>
        <div className="food-form-body mp-form">
          <div className="serving-unit-toggle mp-wrap" role="group" aria-label="Momento del día">
            {PLAN_MEAL_ORDER.map((type) => (
              <button key={type} type="button" className={mealType === type ? 'active' : ''} aria-pressed={mealType === type} onClick={() => setMealType(type)}>{MEAL_LABEL[type]}</button>
            ))}
          </div>

          <div className="food-form-field">
            <label htmlFor="mp-title">Nombre</label>
            <input id="mp-title" value={title} maxLength={120} autoFocus onChange={(e) => setTitle(e.target.value)} placeholder="Ej: Avena con banana" />
          </div>

          <div>
            <div className="food-form-section-label">Alimentos</div>
            {foods.map((food) => {
              const kcal = toFood(food).kcal;
              return (
                <div key={food.key} className="mp-food">
                  <img src={getFoodIconUrl(food.icon_key)} alt="" width={30} height={30} />
                  <span className="mp-food-name">{food.name}</span>
                  <span className="mp-food-kcal">{kcal != null ? `${Math.round(kcal)} kcal` : ''}</span>
                  <input
                    aria-label={`Cantidad de ${food.name}`}
                    value={food.amount}
                    inputMode="decimal"
                    placeholder="—"
                    onChange={(e) => patchFood(food.key, { amount: sanitizePortionInput(e.target.value, food.unit) })}
                  />
                  {food.per ? <span className="mp-food-unit">{servingUnitShort(food.unit)}</span> : (
                    <select aria-label={`Unidad de ${food.name}`} value={food.unit} onChange={(e) => patchFood(food.key, { unit: e.target.value as ServingUnit })}>
                      {(['g', 'ml', 'unit'] as const).map((u) => <option key={u} value={u}>{servingUnitShort(u)}</option>)}
                    </select>
                  )}
                  <button type="button" className="mp-icon-btn" aria-label={`Quitar ${food.name}`} onClick={() => setFoods((list) => list.filter((f) => f.key !== food.key))}><TrashIcon size={15} /></button>
                </div>
              );
            })}
            <div className="food-form-field">
              <input
                value={query}
                aria-label="Agregar alimento"
                placeholder="Buscá en tu catálogo o escribí uno"
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const match = results.find((f) => f.name.toLowerCase().startsWith(search.toLowerCase())); if (match) addFood(fromCatalog(match)); else addTyped(); } }}
              />
            </div>
            {search ? (
              <div className="mp-results">
                {results.map((food) => (
                  <button key={food.id} type="button" onClick={() => addFood(fromCatalog(food))}>
                    <img src={getFoodIconUrl(food.icon_key)} alt="" width={26} height={26} />
                    <span className="mp-food-name">{food.name}{food.brand ? <span className="muted"> · {food.brand}</span> : null}</span>
                    <span className="mp-food-kcal">{formatServingLabel(food.default_serving_grams, food.serving_unit)}</span>
                  </button>
                ))}
                <button type="button" onClick={addTyped}><PlusIcon size={16} /><span className="mp-food-name">Agregar “{search}”</span></button>
              </div>
            ) : null}
          </div>

          <div className="food-form-macros">
            <div className="food-form-macros-head mp-macros-head">
              <span>Valores de la comida</span>
              {manual && hasSum ? <button type="button" className="mp-link" onClick={() => setManual(null)}>Volver a sumar los alimentos</button> : null}
            </div>
            <div className="mp-macros">
              {MACROS.map(({ key, label }) => (
                <div key={key} className="food-form-field">
                  <label htmlFor={`mp-${key}`}>{label}</label>
                  <input
                    id={`mp-${key}`}
                    value={shown(key)}
                    inputMode="decimal"
                    placeholder="—"
                    onChange={(e) => setManual({ kcal: shown('kcal'), protein: shown('protein'), carbs: shown('carbs'), fat: shown('fat'), [key]: sanitizeMacroInput(e.target.value) })}
                  />
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="food-form-section-label">Días</div>
            <div className="serving-unit-toggle mp-wrap" role="group" aria-label="Días">
              <button type="button" className={days.length === 0 ? 'active' : ''} aria-pressed={days.length === 0} onClick={() => setDays([])}>Todos</button>
              {DAYS.map((label, day) => (
                <button key={label} type="button" className={days.includes(day) ? 'active' : ''} aria-pressed={days.includes(day)} onClick={() => toggleDay(day)}>{label}</button>
              ))}
            </div>
          </div>

          <label className="pay-modal-field mp-notes">
            <span>Indicaciones</span>
            <textarea rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Opcional. Ej: podés cambiar el arroz por papa." />
          </label>
        </div>
        <div className="food-form-footer">
          <button type="button" className="btn secondary" onClick={onClose}>Cancelar</button>
          <button type="button" className="btn" disabled={saving} onClick={() => void save()}>{saving ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** El plan de comidas que el entrenador arma para un alumno, y cuánto lo cumple. */
export function MealPlanPanel({ clientId, freeTier }: { clientId: string; freeTier: boolean }): React.JSX.Element {
  const { showToast } = useToast();
  const [items, setItems] = useState<MealPlanItemRow[] | null>(null);
  const [logs, setLogs] = useState<PlanLog[]>([]);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState<MealPlanItemRow | 'new' | null>(null);
  const [removing, setRemoving] = useState<MealPlanItemRow | null>(null);
  const [others, setOthers] = useState<{ id: string; name: string }[]>([]);
  const [copying, setCopying] = useState(false);

  const load = useCallback(async () => {
    const [plan, done] = await Promise.all([
      supabase.from('meal_plan_items').select('*').eq('client_id', clientId),
      supabase.from('meal_logs').select('plan_meal_id,date').eq('user_id', clientId).not('plan_meal_id', 'is', null).gte('date', daysAgo(LOOKBACK_DAYS - 1)),
    ]);
    if (plan.error) { setFailed(true); return; }
    setFailed(false);
    setItems(sortPlan(plan.data as MealPlanItemRow[]));
    setLogs((done.data as PlanLog[] | null) ?? []);
  }, [clientId]);

  useEffect(() => { void load(); }, [load]);

  // Los demás alumnos que ya tienen un plan, para no volver a escribirlo.
  const empty = items?.length === 0;
  useEffect(() => {
    if (!empty) return;
    void (async () => {
      const { data } = await supabase.from('meal_plan_items').select('client_id').neq('client_id', clientId);
      const ids = [...new Set(((data as { client_id: string }[] | null) ?? []).map((r) => r.client_id))];
      if (ids.length === 0) return;
      const { data: people } = await supabase.from('profiles').select('id,full_name').in('id', ids).order('full_name');
      setOthers(((people as { id: string; full_name: string | null }[] | null) ?? []).map((p) => ({ id: p.id, name: p.full_name ?? 'Sin nombre' })));
    })();
  }, [empty, clientId]);

  const today = isoOf(new Date());
  const doneToday = useMemo(() => new Set(logs.filter((l) => l.date === today).map((l) => l.plan_meal_id)), [logs, today]);
  // Cada comida cuenta desde el día en que se agregó al plan. Lo que falta hoy todavía está a tiempo.
  const week = useMemo(() => {
    const done = new Set(logs.map((l) => `${l.plan_meal_id}|${l.date}`));
    let planned = 0;
    let completed = 0;
    for (let n = 0; n < LOOKBACK_DAYS; n++) {
      const date = daysAgo(n);
      for (const item of planForDate(items ?? [], date)) {
        const marked = done.has(`${item.id}|${date}`);
        if (!marked && (n === 0 || isoOf(new Date(item.created_at)) > date)) continue;
        planned++;
        if (marked) completed++;
      }
    }
    return { planned, completed };
  }, [items, logs]);

  const copyFrom = async (source: string) => {
    setCopying(true);
    const { data } = await supabase.from('meal_plan_items').select('*').eq('client_id', source);
    const rows = ((data as MealPlanItemRow[] | null) ?? []).map((row) => ({
      client_id: clientId, meal_type: row.meal_type, title: row.title, notes: row.notes, foods: row.foods, days: row.days,
      energy_kcal: row.energy_kcal, protein_g: row.protein_g, carbs_g: row.carbs_g, fat_g: row.fat_g, sort_order: row.sort_order,
    }));
    const { error } = rows.length ? await supabase.from('meal_plan_items').insert(rows) : { error: true };
    setCopying(false);
    showToast(error ? 'error' : 'success', error ? 'No pudimos copiar el plan.' : 'Plan copiado. Ya lo podés ajustar.');
    if (!error) void load();
  };

  const remove = async () => {
    if (!removing) return;
    const { error } = await supabase.from('meal_plan_items').delete().eq('id', removing.id);
    setRemoving(null);
    if (error) { showToast('error', 'No pudimos sacar la comida.'); return; }
    void load();
  };

  return (
    <div className="card mp-card">
      <div className="mp-head">
        <div>
          <div className="section-title" style={{ margin: 0 }}>Plan de comidas</div>
          {week.planned > 0 ? <div className="sd-section-sub">Últimos 7 días: cumplió {week.completed} de {week.planned} comidas</div> : null}
        </div>
        {items?.length ? <button type="button" className="btn sm" onClick={() => setEditing('new')}><PlusIcon size={14} /> Agregar comida</button> : null}
      </div>

      {freeTier ? <p className="mp-free">Usa la versión gratis, que no incluye Nutrición. Va a ver las comidas cuando tenga Pro o un plan con vos.</p> : null}

      {failed ? <ErrorState message="No pudimos cargar el plan de comidas." onRetry={() => void load()} />
        : items === null ? <LoadingRows rows={3} />
          : items.length === 0 ? (
            <>
              <EmptyState
                icon={<PlateIcon size={22} />}
                title="Todavía no tiene un plan"
                sub="Armale las comidas del día. En la app las va a ver, marcar como hechas y sacarles una foto."
                action={{ label: 'Agregar comida', onClick: () => setEditing('new') }}
              />
              {others.length ? (
                <div className="mp-copy">
                  <select className="inline-select" aria-label="Copiar el plan de otro alumno" disabled={copying} value="" onChange={(e) => void copyFrom(e.target.value)}>
                    <option value="" disabled>{copying ? 'Copiando…' : 'Copiar el plan de…'}</option>
                    {others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                  </select>
                </div>
              ) : null}
            </>
          ) : items.map((item) => {
            const isToday = item.days.length === 0 || item.days.includes(planWeekday(today));
            return (
              <div key={item.id} className="mp-item">
                <span className="nut-meal-tag">{MEAL_LABEL[item.meal_type]}</span>
                <button type="button" className="mp-item-main" onClick={() => setEditing(item)}>
                  <span className="mp-item-title">{item.title}</span>
                  {item.foods.length ? <span className="muted">{planFoodsLine(item.foods)}</span> : null}
                  {item.notes ? <span className="muted">“{item.notes}”</span> : null}
                  <span className="muted">
                    {[
                      item.days.length ? item.days.map((d) => DAYS[d]).join(', ') : 'Todos los días',
                      item.energy_kcal != null ? `${Math.round(item.energy_kcal)} kcal` : null,
                      item.protein_g != null ? `P ${Math.round(item.protein_g)} · C ${Math.round(item.carbs_g ?? 0)} · G ${Math.round(item.fat_g ?? 0)}` : null,
                    ].filter(Boolean).join(' · ')}
                  </span>
                </button>
                {doneToday.has(item.id) ? <span className="mp-done"><CheckIcon size={14} /> Hecha hoy</span>
                  : isToday ? <span className="muted mp-pending">Falta hoy</span> : null}
                <button type="button" className="mp-icon-btn" aria-label={`Sacar ${item.title} del plan`} onClick={() => setRemoving(item)}><TrashIcon size={15} /></button>
              </div>
            );
          })}

      {editing ? (
        <MealEditor
          clientId={clientId}
          item={editing === 'new' ? null : editing}
          order={Math.max(0, ...(items ?? []).map((i) => i.sort_order + 1))}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); void load(); }}
        />
      ) : null}
      <ConfirmDialog
        open={removing !== null}
        title="Sacar del plan"
        message={`“${removing?.title ?? ''}” deja de aparecer en la app. Lo que ya registró queda guardado.`}
        confirmLabel="Sacar"
        cancelLabel="Cancelar"
        danger
        onConfirm={() => void remove()}
        onCancel={() => setRemoving(null)}
      />

      <style>{`
        .mp-card { margin-bottom: 24px; }
        .mp-free { margin: 0 0 12px; padding: 10px 12px; border-radius: var(--radius-sm); background: var(--surface-elevated); font-size: 13px; }
        .mp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 8px; }
        .mp-item { display: flex; align-items: center; gap: 12px; padding: 12px 0; border-top: 1px solid var(--border); }
        .mp-item .nut-meal-tag { width: 92px; text-align: center; }
        .mp-item-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; text-align: left; background: none; border: 0; padding: 0; font: inherit; font-size: 12.5px; color: inherit; cursor: pointer; }
        .mp-item-title { font-size: 14.5px; font-weight: 600; color: var(--text-primary); }
        .mp-item-main:hover .mp-item-title { text-decoration: underline; }
        .mp-done { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 600; color: var(--accent-text); white-space: nowrap; }
        .mp-pending { font-size: 12px; white-space: nowrap; }
        .mp-icon-btn { display: inline-flex; padding: 8px; background: none; border: 0; border-radius: 8px; color: var(--text-tertiary); cursor: pointer; }
        .mp-icon-btn:hover { background: var(--surface-elevated); color: var(--text-primary); }
        .mp-copy { display: flex; justify-content: center; padding-bottom: 12px; }
        .mp-form { max-height: min(70vh, 640px); overflow-y: auto; }
        .mp-wrap { flex-wrap: wrap; }
        .mp-food { display: flex; align-items: center; gap: 8px; padding: 6px 0; }
        .mp-food img, .mp-results img { border-radius: 7px; object-fit: cover; background: var(--surface-elevated); }
        .mp-food-name { flex: 1; min-width: 0; font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .mp-food-kcal, .mp-food-unit { font-size: 12px; color: var(--text-tertiary); white-space: nowrap; }
        .mp-food-unit { width: 34px; }
        .mp-food input { width: 64px; padding: 7px 8px; text-align: right; border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--surface); color: var(--text-primary); font-size: 13.5px; }
        .mp-food select { width: 54px; padding: 7px 4px; border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--surface); color: var(--text-primary); font-size: 12.5px; }
        .mp-results { margin-top: 6px; border: 1px solid var(--border); border-radius: var(--radius-sm); overflow: hidden; }
        .mp-results button { display: flex; align-items: center; gap: 8px; width: 100%; padding: 8px 10px; background: var(--surface); border: 0; border-bottom: 1px solid var(--border); text-align: left; color: var(--text-primary); font: inherit; cursor: pointer; }
        .mp-results button:last-child { border-bottom: 0; }
        .mp-results button:hover { background: var(--surface-elevated); }
        .mp-macros { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
        .mp-macros-head { display: flex; justify-content: space-between; gap: 12px; }
        .mp-link { background: none; border: 0; padding: 0; font: inherit; font-size: 12px; color: var(--accent-text); cursor: pointer; text-transform: none; letter-spacing: 0; }
        .mp-notes { margin-bottom: 4px; }
        @media (max-width: 640px) {
          .mp-item { flex-wrap: wrap; }
          .mp-item-main { flex-basis: 60%; }
          .mp-macros { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
      `}</style>
    </div>
  );
}
