import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ProgramListingRow, ProgramRow } from '@reset-fitness/shared/types/database';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/useToast';
import { formatInputPrice } from '@/lib/planPricing';

const LEVELS = [
  ['', 'Cualquier nivel'],
  ['beginner', 'Principiante'],
  ['intermediate', 'Intermedio'],
  ['advanced', 'Avanzado'],
] as const;

/** Mercado Pago no cobra montos más chicos. */
const MIN_PRICE = 100;

/** Pone un programa a la venta (o gratis) en Explorar, dentro de la app. Quien lo
 * consigue recibe una copia: lo que se edite después no cambia la suya. */
export function PublishProgramModal({ program, listing, hasRoutines, onClose, onSaved }: {
  program: ProgramRow;
  listing: ProgramListingRow | undefined;
  hasRoutines: boolean;
  onClose: () => void;
  onSaved: () => void;
}): React.JSX.Element {
  const { showToast } = useToast();
  const heading = listing?.published ? 'Editar publicación' : 'Publicar en Explorar';
  const [title, setTitle] = useState(listing?.title ?? program.name.slice(0, 80));
  const [description, setDescription] = useState(listing?.description ?? program.note ?? '');
  const [level, setLevel] = useState<string>(listing?.level ?? '');
  const [free, setFree] = useState(listing ? listing.price_ars === 0 : false);
  const [price, setPrice] = useState(listing?.price_ars ? String(listing.price_ars) : '');
  const [mpConnected, setMpConnected] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void supabase.rpc('trainer_mp_connected').then(({ data }) => setMpConnected(data === true));
  }, []);

  const amount = free ? 0 : Number(price);
  const priceOk = free || (amount >= MIN_PRICE && amount <= 10_000_000);
  const ready = hasRoutines && !!title.trim() && priceOk && (free || mpConnected);

  const save = async (published: boolean) => {
    setSaving(true);
    const { error } = published
      ? await supabase.from('program_listings').upsert({
          program_id: program.id,
          trainer_id: program.trainer_id,
          title: title.trim(),
          description: description.trim() || null,
          level: (level || null) as ProgramListingRow['level'],
          price_ars: amount,
          published: true,
          updated_at: new Date().toISOString(),
        })
      : await supabase.from('program_listings').update({ published: false }).eq('program_id', program.id);
    setSaving(false);
    if (error) { showToast('error', 'No pudimos guardar la publicación.'); return; }
    showToast('success', published ? 'Ya se ve en Explorar.' : 'Dejó de verse en Explorar.');
    onSaved();
    onClose();
  };

  return (
    <div className="pay-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={heading}>
      <div className="pay-modal card" onClick={(e) => e.stopPropagation()}>
        <h2 className="payments-panel-title">{heading}</h2>
        <p className="payments-panel-sub" style={{ marginBottom: 18 }}>
          Tus alumnos y quienes usan la app por su cuenta lo van a encontrar con la lupa, en Explorar. Cada uno recibe su propia copia.
        </p>

        {!hasRoutines ? (
          <p className="muted" style={{ margin: 0 }}>Este programa todavía no tiene rutinas. Agregale al menos una y volvé a publicarlo.</p>
        ) : (
          <>
            <label className="pay-modal-field">
              <span>Título</span>
              <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="pay-modal-field">
              <span>Descripción</span>
              <textarea
                rows={4}
                maxLength={1000}
                value={description}
                placeholder="Para quién es, qué va a lograr y qué necesita para hacerlo."
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
            <label className="pay-modal-field">
              <span>Nivel</span>
              <select value={level} onChange={(e) => setLevel(e.target.value)}>
                {LEVELS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <div className="pay-modal-field">
              <span>Precio</span>
              <div className="segmented" role="radiogroup" aria-label="Precio">
                {([[false, 'Pago único'], [true, 'Gratis']] as const).map(([value, label]) => (
                  <button key={label} type="button" role="radio" aria-checked={free === value} className={free === value ? 'active' : ''} onClick={() => setFree(value)}>
                    {label}
                  </button>
                ))}
              </div>
              {!free && (
                <input
                  style={{ marginTop: 8 }}
                  inputMode="numeric"
                  aria-label="Precio en pesos"
                  placeholder="Monto en pesos, por ejemplo 18.000"
                  value={formatInputPrice(price, 'es')}
                  onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))}
                />
              )}
              {!free && !mpConnected ? (
                <p className="muted" style={{ margin: '8px 0 0', fontSize: 13 }}>
                  Para cobrarlo, primero <Link to="/payments/integraciones" className="link-blue">conectá Mercado Pago</Link>.
                </p>
              ) : !free && price && !priceOk ? (
                <p className="muted" style={{ margin: '8px 0 0', fontSize: 13 }}>El mínimo es $ {MIN_PRICE}.</p>
              ) : null}
            </div>
          </>
        )}

        <div className="pay-modal-actions">
          {listing?.published && (
            <button type="button" className="btn danger-outline" style={{ marginRight: 'auto' }} disabled={saving} onClick={() => void save(false)}>
              Dejar de publicar
            </button>
          )}
          <button type="button" className="btn secondary" onClick={onClose}>Cancelar</button>
          {hasRoutines && (
            <button type="button" className="btn primary" disabled={!ready || saving} onClick={() => void save(true)}>
              {saving ? 'Guardando…' : listing?.published ? 'Guardar' : 'Publicar'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
