import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from '@/hooks/useTranslation';
import { anyClient, supabase } from '@/lib/supabase';

interface UserReport {
  id: string;
  reporter_id: string | null;
  reported_id: string;
  reason: string;
  created_at: string;
}

/** Alumnos que otra persona reportó desde la app: aviso en el inicio y lista para revisarlos. */
export function UserReports(): React.JSX.Element | null {
  const { t, i18n, language } = useTranslation();
  const [reports, setReports] = useState<UserReport[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const { data } = await anyClient.from('user_reports').select('id, reporter_id, reported_id, reason, created_at')
        .is('reviewed_at', null).order('created_at', { ascending: false });
      const rows = (data ?? []) as UserReport[];
      if (!active || rows.length === 0) return;
      setReports(rows);
      const ids = [...new Set(rows.flatMap((r) => (r.reporter_id ? [r.reported_id, r.reporter_id] : [r.reported_id])))];
      const { data: people } = await supabase.from('profiles').select('id, full_name').in('id', ids);
      if (active) setNames(Object.fromEntries((people ?? []).map((p) => [p.id, p.full_name ?? ''])));
    })();
    return () => { active = false; };
  }, []);

  if (reports.length === 0) return null;

  const reasons: Record<string, string> = { spam: t.social.report_spam, abuse: t.social.report_abuse, content: t.social.report_content };
  const markReviewed = async (id: string) => {
    const { error } = await anyClient.from('user_reports').update({ reviewed_at: new Date().toISOString() }).eq('id', id);
    if (!error) setReports((list) => list.filter((r) => r.id !== id));
  };

  return (
    <>
      <button type="button" className="dash-pending-banner" onClick={() => setOpen(true)}>
        <span>{i18n(t.dashboard.reports_banner, { count: reports.length })}</span>
        <span className="dash-pending-banner-link">{t.dashboard.reports_review} →</span>
      </button>
      {open ? (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="modal" role="dialog" aria-label={t.dashboard.reports_title} onClick={(e) => e.stopPropagation()}>
            <h2 className="page-title" style={{ fontSize: 18, margin: 0 }}>{t.dashboard.reports_title}</h2>
            <p className="muted" style={{ margin: '4px 0 8px', fontSize: 13 }}>{t.dashboard.reports_hint}</p>
            {reports.map((r) => (
              <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderTop: '1px solid var(--border)' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Link to={`/clients/${r.reported_id}`} style={{ fontWeight: 600, textDecoration: 'underline' }}>{names[r.reported_id] || t.dashboard.activity_student_default}</Link>
                  <div className="muted" style={{ fontSize: 13 }}>
                    {[
                      reasons[r.reason] ?? r.reason,
                      i18n(t.dashboard.reports_by, { name: (r.reporter_id && names[r.reporter_id]) || t.dashboard.reports_someone }),
                      new Date(r.created_at).toLocaleDateString(language === 'es' ? 'es-AR' : 'en-US', { day: 'numeric', month: 'short' }),
                    ].join(' · ')}
                  </div>
                </div>
                <button type="button" className="btn secondary" onClick={() => void markReviewed(r.id)}>{t.dashboard.reports_done}</button>
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="button" className="btn secondary" onClick={() => setOpen(false)}>{t.ui.close}</button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
