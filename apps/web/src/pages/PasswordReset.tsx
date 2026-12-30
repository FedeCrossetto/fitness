import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { PLATFORM_APP_NAME, PLATFORM_LOGO } from '@/lib/platformBrand';
import { supabase } from '@/lib/supabase';

const MIN_LENGTH = 8;

function AuthCard({ title, sub, onSubmit, children }: {
  title: string;
  sub: string;
  onSubmit?: () => Promise<void>;
  children: ReactNode;
}): React.JSX.Element {
  const submit = (e: FormEvent) => { e.preventDefault(); void onSubmit?.(); };
  return (
    <div className="center-screen">
      <form className="login-box card" onSubmit={submit}>
        <img src={PLATFORM_LOGO} alt={PLATFORM_APP_NAME} className="login-logo" />
        <h1 className="page-title">{title}</h1>
        <p className="page-sub">{sub}</p>
        {children}
      </form>
    </div>
  );
}

/** Pide el mail y manda el link para elegir una contraseña nueva. */
export function ForgotPasswordPage(): React.JSX.Element {
  const initial = (useLocation().state as { email?: string } | null)?.email ?? '';
  const [email, setEmail] = useState(initial);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const send = async () => {
    const address = email.trim();
    if (!address || sending) return;
    setError(null);
    setSending(true);
    const { data, error: failed } = await supabase.functions.invoke<{ ok?: boolean; oauth_provider?: string }>(
      'custom-request-password-reset',
      { body: { email: address, panel: true } },
    );
    setSending(false);
    if (failed || !data?.ok) { setError('No pudimos mandar el mail. Probá de nuevo en un rato.'); return; }
    if (data.oauth_provider) {
      setError(`Esa cuenta entra con ${data.oauth_provider === 'apple' ? 'Apple' : 'Google'}: la contraseña se cambia ahí.`);
      return;
    }
    setSentTo(address);
  };

  if (sentTo) {
    return (
      <AuthCard title="Revisá tu mail" sub={`Si ${sentTo} tiene una cuenta, te llega un link para elegir una contraseña nueva. Vence en 30 minutos.`}>
        <p className="muted" style={{ fontSize: 13, textAlign: 'center', marginBottom: 20 }}>¿No aparece? Fijate en correo no deseado.</p>
        <Link to="/login" state={{ email: sentTo }} className="btn" style={{ width: '100%', textAlign: 'center', textDecoration: 'none' }}>Volver a ingresar</Link>
        <button type="button" className="login-link" onClick={() => setSentTo(null)}>Usar otro mail</button>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Recuperar contraseña" sub="Escribí el mail con el que entrás al panel." onSubmit={send}>
      {error ? <div className="toast error" role="alert">{error}</div> : null}
      <div className="field">
        <label htmlFor="forgot-email">Email</label>
        <input id="forgot-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoFocus required />
      </div>
      <button className="btn" type="submit" disabled={sending} style={{ width: '100%' }}>{sending ? 'Enviando…' : 'Mandarme el link'}</button>
      <Link to="/login" className="login-link">Volver a ingresar</Link>
    </AuthCard>
  );
}

/** Se abre desde el mail: elige la contraseña nueva y entra al panel. */
export function ResetPasswordPage(): React.JSX.Element {
  const navigate = useNavigate();
  const [link] = useState(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    return { token: params.get('token') ?? '', email: params.get('email') ?? '' };
  });
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(!link.token || !link.email);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving) return;
    if (password.length < MIN_LENGTH) { setError(`Usá al menos ${MIN_LENGTH} caracteres.`); return; }
    if (password !== repeat) { setError('Las contraseñas no coinciden.'); return; }
    setError(null);
    setSaving(true);
    const { data, error: failed } = await supabase.functions.invoke<{ ok?: boolean }>(
      'custom-confirm-password-reset',
      { body: { ...link, new_password: password } },
    );
    // El largo y los datos ya se validaron: un 400 es el link.
    if ((failed?.context as Response | undefined)?.status === 400) { setExpired(true); return; }
    if (failed || !data?.ok) { setSaving(false); setError('No pudimos guardar la contraseña. Probá de nuevo.'); return; }
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: link.email, password });
    navigate(signInError ? '/login' : '/', { replace: true, state: { email: link.email } });
  };

  if (expired) {
    return (
      <AuthCard title="El link ya no sirve" sub="Venció o ya se usó. Pedí uno nuevo y usá el último mail que te llegue.">
        <Link to="/olvide" state={{ email: link.email }} replace className="btn" style={{ width: '100%', textAlign: 'center', textDecoration: 'none' }}>Pedir otro link</Link>
        <Link to="/login" className="login-link">Volver a ingresar</Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Contraseña nueva" sub={`Para ${link.email}`} onSubmit={save}>
      {error ? <div className="toast error" role="alert">{error}</div> : null}
      <input type="email" value={link.email} autoComplete="username" readOnly hidden />
      <div className="field">
        <label htmlFor="new-password">Contraseña nueva</label>
        <input id="new-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={MIN_LENGTH} autoFocus required />
      </div>
      <div className="field">
        <label htmlFor="repeat-password">Repetila</label>
        <input id="repeat-password" type="password" value={repeat} onChange={(e) => setRepeat(e.target.value)} autoComplete="new-password" required />
      </div>
      <button className="btn" type="submit" disabled={saving} style={{ width: '100%' }}>{saving ? 'Guardando…' : 'Guardar y entrar'}</button>
    </AuthCard>
  );
}
