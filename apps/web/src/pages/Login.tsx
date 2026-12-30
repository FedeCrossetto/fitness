import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { PLATFORM_APP_NAME, PLATFORM_LOGO } from '@/lib/platformBrand';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { useTranslation } from '@/hooks/useTranslation';
import { FullScreenLoader } from '@/components/ui';

export function LoginPage(): React.JSX.Element {
  const { session, loading } = useAuth();
  const { t } = useTranslation();
  const [email, setEmail] = useState(String((useLocation().state as { email?: string } | null)?.email ?? ''));
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Mientras resuelve auth (o carga el perfil tras login) mostramos loader, no el form.
  if (loading) return <FullScreenLoader />;
  if (session) return <Navigate to="/" replace />;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) setError('Email o contraseña incorrectos.');
    setSubmitting(false);
  };

  return (
    <div className="center-screen">
      <form className="login-box card" onSubmit={(e) => void onSubmit(e)}>
        <img src={PLATFORM_LOGO} alt={PLATFORM_APP_NAME} className="login-logo" />
        <h1 className="page-title">{PLATFORM_APP_NAME}</h1>
        <p className="page-sub">{t.dashboard.trainer_panel}</p>
        {error ? <div className="toast error">{error}</div> : null}
        <div className="field">
          <label htmlFor="login-email">Email</label>
          <input id="login-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </div>
        <div className="field">
          <label htmlFor="login-password">Contraseña</label>
          <input
            id="login-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </div>
        <button className="btn" type="submit" disabled={submitting} style={{ width: '100%' }}>
          {submitting ? 'Ingresando…' : 'Ingresar'}
        </button>
        <Link to="/olvide" state={{ email }} className="login-link">¿Olvidaste tu contraseña?</Link>
      </form>
    </div>
  );
}
