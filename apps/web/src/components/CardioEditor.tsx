import { useEffect, useState } from 'react';
import {
  CARDIO_KIND_COLOR, CARDIO_MAX_DEPTH, cardioDepth, CARDIO_MAX_TIMES, CARDIO_SPORTS, CARDIO_STEP_KINDS,
  cardioKindLabel, cardioSportLabel, cardioTotals, cloneCardioNode, createCardioRepeat, createCardioStep,
  formatCardioDistance, formatCardioTime, formatPace, mapCardioNodes, moveCardioNode, parsePace, relocateCardioNode,
  type CardioDuration, type CardioNode, type CardioPlan, type CardioRepeat, type CardioSport, type CardioStep,
  type CardioStepKind, type CardioTarget,
} from '@reset-fitness/shared';
import { CardMenu } from '@/components/CardMenu';
import { CardioProfile, CardioStepList } from '@/components/CardioPlanView';
import { GripIcon, PlusIcon } from '@/components/icons';

type Drop = { id: string; place: 'before' | 'after' | 'inside' } | null;

interface TreeActions {
  sport: CardioSport;
  dragId: string | null;
  drop: Drop;
  update: (id: string, fn: (n: CardioNode) => CardioNode) => void;
  remove: (id: string) => void;
  duplicate: (id: string) => void;
  move: (id: string, delta: -1 | 1) => void;
  ungroup: (id: string) => void;
  wrap: (id: string) => void;
  append: (parentId: string | null, node: CardioNode) => void;
  setDragId: (id: string | null) => void;
  setDrop: (drop: Drop) => void;
  commitDrop: () => void;
}

/** Editor de sesión de cardio por pasos, estilo Garmin: calentamiento,
 * trabajo, recuperación, enfriamiento y ciclos que se pueden anidar. */
export function CardioEditor({ plan, onChange }: { plan: CardioPlan; onChange: (plan: CardioPlan) => void }): React.JSX.Element {
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop>(null);
  const setSteps = (steps: CardioNode[]) => { if (steps !== plan.steps) onChange({ ...plan, steps }); };

  const actions: TreeActions = {
    sport: plan.sport,
    dragId,
    drop,
    update: (id, fn) => setSteps(mapCardioNodes(plan.steps, id, (n) => [fn(n)])),
    remove: (id) => setSteps(mapCardioNodes(plan.steps, id, () => [])),
    duplicate: (id) => setSteps(mapCardioNodes(plan.steps, id, (n) => [n, cloneCardioNode(n)])),
    move: (id, delta) => setSteps(moveCardioNode(plan.steps, id, delta)),
    ungroup: (id) => setSteps(mapCardioNodes(plan.steps, id, (n) => (n.type === 'repeat' ? n.steps : [n]))),
    wrap: (id) => setSteps(mapCardioNodes(plan.steps, id, (n) => [createCardioRepeat(4, [n, createCardioStep('rest')], true)])),
    append: (parentId, node) => setSteps(parentId === null
      ? [...plan.steps, node]
      : mapCardioNodes(plan.steps, parentId, (n) => [n.type === 'repeat' ? { ...n, steps: [...n.steps, node] } : n])),
    setDragId,
    setDrop,
    commitDrop: () => {
      if (dragId && drop) setSteps(relocateCardioNode(plan.steps, dragId, drop.id, drop.place));
      setDragId(null);
      setDrop(null);
    },
  };

  return (
    <div className="cardio-editor">
      <div className="cardio-top">
        <label>
          <span className="field-label">Deporte</span>
          <select className="hevy-input" value={plan.sport} onChange={(e) => onChange({ ...plan, sport: e.target.value as CardioSport })}>
            {CARDIO_SPORTS.map((s) => <option key={s} value={s}>{cardioSportLabel(s)}</option>)}
          </select>
        </label>
        <label>
          <span className="field-label">Distancia total (opcional)</span>
          <span className="cardio-unit-input">
            <NumberField
              label="Distancia total en kilómetros"
              value={plan.goalMeters == null ? null : plan.goalMeters / 1000}
              min={0} max={1000} decimals={2} placeholder="Ej. 12"
              onCommit={(km) => onChange({ ...plan, goalMeters: km ? Math.round(km * 1000) : null })}
            />
            <span>km</span>
          </span>
        </label>
      </div>

      {plan.steps.length === 0 && <div className="prog-drop">La sesión no tiene pasos todavía.</div>}
      <NodeList nodes={plan.steps} depth={0} actions={actions} />
      <AddButtons depth={0} onAdd={(node) => actions.append(null, node)} />
    </div>
  );
}

/** Totales, perfil de intensidad y vista previa de lo que recibe el alumno. */
export function CardioSummaryPanel({ plan, saveState }: { plan: CardioPlan; saveState: 'saved' | 'saving' | 'error' }): React.JSX.Element {
  const totals = cardioTotals(plan);
  const exact = totals.meters === 0 && totals.openSteps === 0;
  return (
    <div className="card summary-card cardio-summary">
      <div className="summary-title">Resumen</div>
      <CardioProfile plan={plan} height={72} />
      <div className="cardio-totals">
        <div><strong>{totals.totalMeters ? formatCardioDistance(totals.totalMeters) : '—'}</strong><span>Distancia</span></div>
        <div>
          <strong>{totals.estimatedSeconds ? `${exact ? '' : '~'}${formatCardioTime(exact ? totals.estimatedSeconds : Math.round(totals.estimatedSeconds / 60) * 60)}` : '—'}</strong>
          <span>Duración</span>
        </div>
        <div><strong>{totals.segments}</strong><span>Pasos</span></div>
      </div>
      <div className="cardio-preview-title">Así lo ve el alumno</div>
      {plan.steps.length > 0
        ? <CardioStepList nodes={plan.steps} sport={plan.sport} />
        : <p className="muted" style={{ margin: 0, fontSize: 13 }}>Agregá un paso para empezar.</p>}
      <div className={`cardio-save cardio-save--${saveState}`} role="status">
        {saveState === 'saving' ? 'Guardando…' : saveState === 'error' ? 'No se pudo guardar. Se reintenta con el próximo cambio.' : 'Cambios guardados'}
      </div>
    </div>
  );
}

function NodeList({ nodes, depth, actions }: { nodes: CardioNode[]; depth: number; actions: TreeActions }): React.JSX.Element {
  return (
    <>
      {nodes.map((node, i) => (
        <NodeShell key={node.id} node={node} first={i === 0} last={i === nodes.length - 1} depth={depth} actions={actions} />
      ))}
    </>
  );
}

function NodeShell({ node, first, last, depth, actions }: {
  node: CardioNode; first: boolean; last: boolean; depth: number; actions: TreeActions;
}): React.JSX.Element {
  const [menuOpen, setMenuOpen] = useState(false);
  const [armed, setArmed] = useState(false);
  const isRepeat = node.type === 'repeat';
  const dropHere = actions.drop?.id === node.id && actions.dragId !== node.id ? actions.drop.place : null;

  const onDragOver = (e: React.DragEvent) => {
    if (!actions.dragId) return;
    e.preventDefault();
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const y = (e.clientY - r.top) / r.height;
    const place = isRepeat && y > 0.25 && y < 0.75 ? 'inside' : y < 0.5 ? 'before' : 'after';
    if (actions.drop?.id !== node.id || actions.drop.place !== place) actions.setDrop({ id: node.id, place });
  };

  const menu = (
    <CardMenu
      open={menuOpen}
      onToggle={() => setMenuOpen((v) => !v)}
      items={[
        ...(!first ? [{ label: 'Subir', onClick: () => actions.move(node.id, -1) }] : []),
        ...(!last ? [{ label: 'Bajar', onClick: () => actions.move(node.id, 1) }] : []),
        { label: 'Duplicar', onClick: () => actions.duplicate(node.id) },
        ...(depth + cardioDepth([node]) < CARDIO_MAX_DEPTH
          ? [{ label: isRepeat ? 'Repetir este ciclo' : 'Repetir este paso', onClick: () => actions.wrap(node.id) }] : []),
        ...(isRepeat ? [{ label: 'Desarmar ciclo', onClick: () => actions.ungroup(node.id) }] : []),
        { label: isRepeat ? 'Eliminar ciclo' : 'Eliminar paso', onClick: () => actions.remove(node.id), danger: true },
      ]}
    />
  );
  // Solo se arrastra desde la manija: si no, no se podría seleccionar texto.
  const grip = (
    <span className="cardio-grip" title="Arrastrar para mover" onMouseDown={() => setArmed(true)} onMouseUp={() => setArmed(false)}>
      <GripIcon size={16} />
    </span>
  );

  return (
    <div
      className={`cardio-node${actions.dragId === node.id ? ' dragging' : ''}${dropHere ? ` drop-${dropHere}` : ''}`}
      draggable={armed}
      onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.effectAllowed = 'move'; actions.setDragId(node.id); }}
      onDragEnd={(e) => { e.stopPropagation(); setArmed(false); actions.setDragId(null); actions.setDrop(null); }}
      onDragOver={onDragOver}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); actions.commitDrop(); }}
    >
      {node.type === 'repeat'
        ? <RepeatCard node={node} depth={depth} actions={actions} grip={grip} menu={menu} />
        : <StepCard node={node} actions={actions} grip={grip} menu={menu} />}
    </div>
  );
}

function RepeatCard({ node, depth, actions, grip, menu }: {
  node: CardioRepeat; depth: number; actions: TreeActions; grip: React.ReactNode; menu: React.ReactNode;
}): React.JSX.Element {
  const patch = (p: Partial<CardioRepeat>) => actions.update(node.id, (n) => ({ ...n, ...p }) as CardioNode);
  const lastStep = node.steps[node.steps.length - 1];
  const endsInRest = node.steps.length > 1 && lastStep?.type === 'step' && (lastStep.kind === 'rest' || lastStep.kind === 'recovery');
  return (
    <div className="cardio-repeat">
      <div className="cardio-repeat-head">
        {grip}
        <span>Repetir</span>
        <NumberField label="Cantidad de repeticiones" value={node.times} min={1} max={CARDIO_MAX_TIMES} onCommit={(v) => patch({ times: v ?? 1 })} />
        <span>veces</span>
        {endsInRest && (
          <label className="cardio-check">
            <input type="checkbox" checked={node.skipLastRest} onChange={(e) => patch({ skipLastRest: e.target.checked })} />
            Saltear la última pausa
          </label>
        )}
        <span className="cardio-spacer" />
        {menu}
      </div>
      <div className="cardio-repeat-body">
        {node.steps.length === 0 && <div className="cardio-empty">Ciclo vacío: agregale pasos.</div>}
        <NodeList nodes={node.steps} depth={depth + 1} actions={actions} />
        <AddButtons depth={depth + 1} onAdd={(child) => actions.append(node.id, child)} />
      </div>
    </div>
  );
}

function StepCard({ node, actions, grip, menu }: { node: CardioStep; actions: TreeActions; grip: React.ReactNode; menu: React.ReactNode }): React.JSX.Element {
  const patch = (p: Partial<CardioStep>) => actions.update(node.id, (n) => ({ ...n, ...p }) as CardioNode);
  return (
    <div className="cardio-step" style={{ borderLeftColor: CARDIO_KIND_COLOR[node.kind] }}>
      {grip}
      <div className="cardio-step-grid">
        <label>
          <span>Paso</span>
          <select value={node.kind} onChange={(e) => patch({ kind: e.target.value as CardioStepKind })}>
            {CARDIO_STEP_KINDS.map((k) => <option key={k} value={k}>{cardioKindLabel(k, actions.sport)}</option>)}
          </select>
        </label>
        <DurationFields value={node.duration} onChange={(duration) => patch({ duration })} />
        <TargetFields value={node.target} onChange={(target) => patch({ target })} />
        <label className="cardio-note">
          <span>Indicación (opcional)</span>
          <TextField value={node.note ?? ''} placeholder="Ej. Cuesta, ritmo cómodo…" onCommit={(v) => patch({ note: v.trim() || null })} />
        </label>
      </div>
      {menu}
    </div>
  );
}

function DurationFields({ value, onChange }: { value: CardioDuration; onChange: (d: CardioDuration) => void }): React.JSX.Element {
  // La unidad se elige sola al cargar y después la maneja el coach.
  const [unit, setUnit] = useState<'m' | 'km'>(value.type === 'distance' && value.meters >= 1000 ? 'km' : 'm');
  const changeType = (type: CardioDuration['type']) => {
    if (type === 'time') onChange({ type, seconds: 300 });
    else if (type === 'distance') { setUnit('km'); onChange({ type, meters: 1000 }); }
    else onChange({ type: 'open' });
  };
  return (
    <div className="cardio-field">
      <span>Duración</span>
      <div className="cardio-inline">
        <select aria-label="Tipo de duración" value={value.type} onChange={(e) => changeType(e.target.value as CardioDuration['type'])}>
          <option value="time">Tiempo</option>
          <option value="distance">Distancia</option>
          <option value="open">Libre (botón Listo)</option>
        </select>
        {value.type === 'time' && (
          <>
            <NumberField label="Minutos" value={Math.floor(value.seconds / 60)} min={0} max={1440}
              onCommit={(m) => onChange({ type: 'time', seconds: Math.max(1, (m ?? 0) * 60 + (value.seconds % 60)) })} />
            <em>min</em>
            <NumberField label="Segundos" value={value.seconds % 60} min={0} max={59}
              onCommit={(s) => onChange({ type: 'time', seconds: Math.max(1, Math.floor(value.seconds / 60) * 60 + (s ?? 0)) })} />
            <em>seg</em>
          </>
        )}
        {value.type === 'distance' && (
          <>
            <NumberField label="Distancia" value={unit === 'km' ? value.meters / 1000 : value.meters} min={0} max={1_000_000} decimals={unit === 'km' ? 2 : 0}
              onCommit={(v) => { if (v) onChange({ type: 'distance', meters: Math.max(1, Math.round(unit === 'km' ? v * 1000 : v)) }); }} />
            <select aria-label="Unidad" value={unit} onChange={(e) => setUnit(e.target.value as 'm' | 'km')}>
              <option value="m">m</option>
              <option value="km">km</option>
            </select>
          </>
        )}
      </div>
    </div>
  );
}

function TargetFields({ value, onChange }: { value: CardioTarget; onChange: (t: CardioTarget) => void }): React.JSX.Element {
  const changeType = (type: CardioTarget['type']) => {
    if (type === 'zone') onChange({ type, zone: 2 });
    else if (type === 'pace') onChange({ type, from: 300, to: 330 });
    else if (type === 'hr') onChange({ type, from: 130, to: 145 });
    else if (type === 'rpe') onChange({ type, from: 5, to: 6 });
    else onChange({ type: 'none' });
  };
  const range = value.type === 'hr' || value.type === 'rpe' ? value : null;
  const setRange = (from: number, to: number) => {
    if (range) onChange({ type: range.type, from: Math.min(from, to), to: Math.max(from, to) });
  };
  const [min, max] = range?.type === 'hr' ? [40, 230] : [1, 10];
  return (
    <div className="cardio-field">
      <span>Objetivo</span>
      <div className="cardio-inline">
        <select aria-label="Tipo de objetivo" value={value.type} onChange={(e) => changeType(e.target.value as CardioTarget['type'])}>
          <option value="none">Sin objetivo</option>
          <option value="zone">Zona</option>
          <option value="pace">Ritmo</option>
          <option value="hr">Frecuencia cardíaca</option>
          <option value="rpe">Esfuerzo (RPE)</option>
        </select>
        {value.type === 'zone' && (
          <select aria-label="Zona" value={value.zone} onChange={(e) => onChange({ type: 'zone', zone: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5].map((z) => <option key={z} value={z}>Z{z}</option>)}
          </select>
        )}
        {value.type === 'pace' && (
          <>
            <PaceField label="Ritmo más rápido" value={value.from} onCommit={(p) => onChange({ type: 'pace', from: Math.min(p, value.to), to: Math.max(p, value.to) })} />
            <em>a</em>
            <PaceField label="Ritmo más lento" value={value.to} onCommit={(p) => onChange({ type: 'pace', from: Math.min(p, value.from), to: Math.max(p, value.from) })} />
            <em>/km</em>
          </>
        )}
        {range && (
          <>
            <NumberField label="Desde" value={range.from} min={min} max={max} onCommit={(v) => setRange(v ?? min!, range.to)} />
            <em>a</em>
            <NumberField label="Hasta" value={range.to} min={min} max={max} onCommit={(v) => setRange(range.from, v ?? max!)} />
            {range.type === 'hr' && <em>ppm</em>}
          </>
        )}
      </div>
    </div>
  );
}

function AddButtons({ depth, onAdd }: { depth: number; onAdd: (node: CardioNode) => void }): React.JSX.Element {
  return (
    <div className="cardio-add">
      <button type="button" className="rex-add-rest" onClick={() => onAdd(createCardioStep('work'))}><PlusIcon size={13} /> Agregar paso</button>
      {depth < CARDIO_MAX_DEPTH && (
        <button type="button" className="rex-add-rest" onClick={() => onAdd(createCardioRepeat(4, [createCardioStep('work', { duration: { type: 'distance', meters: 400 } }), createCardioStep('rest')], true))}>
          <PlusIcon size={13} /> Agregar ciclo
        </button>
      )}
    </div>
  );
}

// ── Campos con borrador: confirman al salir o con Enter ───────────────────

function useDraft(value: string): [string, (v: string) => void] {
  const [draft, setDraft] = useState(value);
  useEffect(() => { setDraft(value); }, [value]);
  return [draft, setDraft];
}

const blurOnEnter = (e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') e.currentTarget.blur(); };

function NumberField({ label, value, min, max, decimals = 0, placeholder, onCommit }: {
  label: string; value: number | null; min: number; max: number; decimals?: number; placeholder?: string; onCommit: (v: number | null) => void;
}): React.JSX.Element {
  const shown = value == null ? '' : String(Number(value.toFixed(decimals))).replace('.', ',');
  const [draft, setDraft] = useDraft(shown);
  const commit = () => {
    if (draft === shown) return;
    const n = Number(draft.replace(',', '.'));
    if (draft.trim() === '') onCommit(null);
    else if (Number.isFinite(n)) {
      const clean = Number(Math.min(max, Math.max(min, n)).toFixed(decimals));
      if (clean !== value) { onCommit(clean); return; }
    }
    setDraft(shown);
  };
  return (
    <input
      className="cardio-num" aria-label={label} inputMode={decimals ? 'decimal' : 'numeric'} placeholder={placeholder} value={draft}
      onFocus={(e) => e.currentTarget.select()} onKeyDown={blurOnEnter} onBlur={commit}
      onChange={(e) => setDraft(e.target.value.replace(decimals ? /[^\d.,]/g : /\D/g, ''))}
    />
  );
}

function PaceField({ label, value, onCommit }: { label: string; value: number; onCommit: (v: number) => void }): React.JSX.Element {
  const [draft, setDraft] = useDraft(formatPace(value));
  return (
    <input
      className="cardio-num" aria-label={label} value={draft} onKeyDown={blurOnEnter} onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft(e.target.value.replace(/[^\d:]/g, ''))}
      onBlur={() => { const p = parsePace(draft); if (p != null && p !== value) onCommit(p); else setDraft(formatPace(value)); }}
    />
  );
}

function TextField({ value, placeholder, onCommit }: { value: string; placeholder: string; onCommit: (v: string) => void }): React.JSX.Element {
  const [draft, setDraft] = useDraft(value);
  return (
    <input
      type="text" value={draft} placeholder={placeholder} maxLength={120} onKeyDown={blurOnEnter}
      onChange={(e) => setDraft(e.target.value)} onBlur={() => { if (draft !== value) onCommit(draft); }}
    />
  );
}
