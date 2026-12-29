import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useTranslation } from '@/hooks/useTranslation';
import { usePendingFoodCount } from '@/hooks/usePendingFoodCount';
import { useBrandingHead, useTrainerBranding } from '@/hooks/useTrainerBranding';
import { ConfirmDialog } from '@/components/ui';
import { APP_TERMS_URL } from '@reset-fitness/shared';
import type { Language } from '@reset-fitness/shared';
import {
  GridIcon, MenuIcon, BrushIcon, UsersIcon, LogOutIcon,
  GroupsIcon, CreditCardIcon,
  DumbbellIcon, NutritionIcon, SettingsIcon, ChevronDownIcon, ChevronRightIcon,
  MegaphoneIcon, TrophyIcon, PuzzleIcon, BookOpenIcon,
} from '@/components/icons';
import { resolveAvatarUrl, initials } from '@/lib/avatarUrl';
import { FloatingChatWidget } from '@/components/FloatingChatWidget';

// ── Types ─────────────────────────────────────────────────────────────────────

type NavItem  = { to: string; label: string; end?: boolean; icon: () => React.JSX.Element; badge?: number; mock?: boolean; subheading?: string };
type NavGroup = { section: string; items: NavItem[] };

// ── Collapse toggle icon ───────────────────────────────────────────────────────

function CollapseIcon({ collapsed }: { collapsed: boolean }): React.JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
      {collapsed
        ? <path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
        : <path d="M10 3L5 8l5 5"  stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
      }
    </svg>
  );
}

function Avatar({ name, url, size = 'md', title }: { name?: string | null; url?: string | null; size?: 'md' | 'sm'; title?: string }): React.JSX.Element {
  const cls = `avatar${size === 'sm' ? ' avatar--sm' : ''}`;
  const resolved = resolveAvatarUrl(url);
  if (resolved) {
    return (
      <div className={cls} title={title} style={{ padding: 0, overflow: 'hidden' }}>
        <img src={resolved} alt={name ?? ''} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} />
      </div>
    );
  }
  return <div className={cls} title={title}>{initials(name).toUpperCase()}</div>;
}

// ── Component ─────────────────────────────────────────────────────────────────

const NARROW = '(max-width: 820px)';
const watchNarrow = (notify: () => void) => {
  const query = window.matchMedia(NARROW);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
};
const useNarrow = (): boolean => useSyncExternalStore(watchNarrow, () => window.matchMedia(NARROW).matches);

export function Layout(): React.JSX.Element {
  const { profile, signOut, isAdmin, isTrainer } = useAuth();
  const { t, language, setLanguage } = useTranslation();

  // Idioma es una preferencia del entrenador guardada en profiles.locale —
  // se sincroniza una sola vez al cargar el perfil (el toggle vive en /settings).
  const syncedProfileId = useRef<string | null>(null);
  useEffect(() => {
    if (!profile || syncedProfileId.current === profile.id) return;
    syncedProfileId.current = profile.id;
    if ((profile.locale === 'en' || profile.locale === 'es') && profile.locale !== language) {
      setLanguage(profile.locale as Language);
    }
  }, [profile, language, setLanguage]);
  const pendingFoodCount = usePendingFoodCount();
  const { appName: appBrandName, logoUrl } = useTrainerBranding();
  useBrandingHead(appBrandName, logoUrl);
  const navigate = useNavigate();
  const location = useLocation();
  const isOverview = location.pathname === '/';

  const [collapsed,        setCollapsed]        = useState<Record<string, boolean>>({});
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    localStorage.getItem('sb-collapsed') === '1'
  );
  const [signOutOpen, setSignOutOpen] = useState(false);

  const toggleSidebar = () => {
    setSidebarCollapsed((v) => {
      const next = !v;
      localStorage.setItem('sb-collapsed', next ? '1' : '0');
      return next;
    });
  };

  const toggleSection = (section: string) => {
    setCollapsed((prev) => ({ ...prev, [section]: !prev[section] }));
  };

  // Build translated nav — rebuilt on every language change because `t` reference changes
  const NAV: NavGroup[] = [
    {
      section: t.web.nav_main,
      items: [
        { to: '/',           label: t.web.overview,    end: true, icon: () => <GridIcon />       },
        { to: '/challenges', label: t.web.goals,                 icon: () => <TrophyIcon />     },
        { to: '/groups',     label: t.web.groups,                icon: () => <GroupsIcon />     },
        { to: '/clients',    label: t.web.clients,               icon: () => <UsersIcon />      },
      ],
    },
    {
      section: t.web.nav_billing,
      items: [
        { to: '/payments',              label: t.web.payments,                end: true, icon: () => <CreditCardIcon /> },
        { to: '/payments/planes',       label: t.web.manage_plans,                       icon: () => <BookOpenIcon />   },
        { to: '/payments/integraciones',label: t.web.payment_integrations,               icon: () => <PuzzleIcon />     },
      ],
    },
    {
      section: t.web.nav_library,
      items: [
        { to: '/programs', label: t.web.program, icon: () => <DumbbellIcon />,  subheading: t.web.nav_training  },
        { to: '/exercises', label: t.web.exercises_library, icon: () => <DumbbellIcon /> },
        { to: '/foods',    label: t.web.foods,   icon: () => <NutritionIcon />, subheading: t.web.nav_nutrition, badge: pendingFoodCount || undefined },
      ],
    },
    {
      section: t.web.nav_content,
      items: [
        { to: '/branding',      label: t.web.branding,      icon: () => <BrushIcon />    },
        { to: '/announcements', label: t.web.announcements, icon: () => <MegaphoneIcon /> },
      ],
    },
    {
      section: t.web.nav_other,
      items: [
        { to: '/settings', label: t.web.settings, icon: () => <SettingsIcon /> },
      ],
    },
  ];

  // En el celular el menú va por encima, y se cierra al elegir una pantalla.
  const narrow = useNarrow();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => { setMenuOpen(false); }, [location.pathname, narrow]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const sc = !narrow && sidebarCollapsed;

  const handleSignOut = () => {
    if (sc) {
      setSignOutOpen(true);
      return;
    }
    void signOut();
  };

  return (
    <div className="app-shell">
      <ConfirmDialog
        open={signOutOpen}
        title={t.auth.sign_out_title}
        message={t.auth.sign_out_msg}
        confirmLabel={t.auth.sign_out_yes}
        cancelLabel={t.ui.cancel}
        onConfirm={() => {
          setSignOutOpen(false);
          void signOut();
        }}
        onCancel={() => setSignOutOpen(false)}
      />
      {narrow && menuOpen ? <div className="sidebar-scrim" onClick={() => setMenuOpen(false)} /> : null}
      <aside className={`sidebar${sc ? ' sidebar--collapsed' : ''}${menuOpen ? ' sidebar--open' : ''}`} inert={narrow && !menuOpen}>

        {/* Brand + collapse toggle row */}
        <div className="sidebar-top">
          <NavLink to="/" end className="brand" aria-label="Inicio">
            {logoUrl ? (
              <img src={logoUrl} alt="" className="brand-logo" />
            ) : (
              <span className="brand-logo brand-logo--initial" aria-hidden>
                {appBrandName.charAt(0).toUpperCase()}
              </span>
            )}
            {!sc && (
              <div className="brand-text">
                <span className="brand-name">{appBrandName}</span>
              </div>
            )}
          </NavLink>
          <button
            className="sidebar-collapse-btn"
            onClick={narrow ? () => setMenuOpen(false) : toggleSidebar}
            title={sc ? t.web.expand : t.web.collapse}
            aria-label={sc ? t.web.expand : t.web.collapse}
          >
            <CollapseIcon collapsed={sc} />
          </button>
        </div>

        {/* Nav */}
        <nav className="nav">
          {NAV.map((group) => {
            const isCollapsed = collapsed[group.section] ?? false;
            return (
              <div key={group.section} className="nav-section">
                {!sc && (
                  <button
                    className="nav-section-title"
                    onClick={() => toggleSection(group.section)}
                    aria-expanded={!isCollapsed}
                  >
                    {group.section}
                    <span className={`nav-section-chevron${isCollapsed ? ' collapsed' : ''}`}>
                      <ChevronDownIcon size={12} />
                    </span>
                  </button>
                )}
                {!isCollapsed && group.items.map((item) => (
                  <React.Fragment key={item.to}>
                  {item.subheading && !sc && (
                    <span className="nav-subheading">{item.subheading}</span>
                  )}
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }: { isActive: boolean }) => `nav-link${isActive ? ' active' : ''}`}
                  >
                    <span className="nav-icon">{item.icon()}</span>
                    {!sc && <span className="nav-label">{item.label}</span>}
                    {sc && <span className="nav-tooltip">{item.label}</span>}
                    {item.badge ? (
                      <span className="nav-badge">{item.badge}</span>
                    ) : null}
                    {!sc && item.mock ? (
                      <span className="nav-mock" title="Datos simulados — aún no conectado">mock</span>
                    ) : null}
                  </NavLink>
                  </React.Fragment>
                ))}
              </div>
            );
          })}
        </nav>

        <div className="spacer" />

        {/* Footer */}
        <div className="sidebar-footer">
          <div className={`user-card${sc ? ' user-card--compact' : ''}`}>
            <Avatar name={profile?.full_name} url={profile?.avatar_url} title={sc ? (profile?.full_name ?? 'Entrenador') : undefined} />
            {!sc && (
              <div className="user-meta">
                <span className="user-name">{profile?.full_name ?? 'Entrenador'}</span>
                <span className={`role-badge ${isAdmin ? 'admin' : 'trainer'}`}>
                  {isAdmin ? t.web.role_admin : isTrainer ? t.web.role_trainer : t.web.role_user}
                </span>
              </div>
            )}
            <button className="signout" onClick={handleSignOut} aria-label={t.auth.sign_out} title={t.auth.sign_out}>
              <LogOutIcon size={16} />
            </button>
          </div>
          {!sc && (
            <a href={APP_TERMS_URL} target="_blank" rel="noopener noreferrer" className="sidebar-legal-link">
              {t.web.terms_and_conditions}
            </a>
          )}
        </div>
      </aside>

      <main className="main">
        {/* Topbar */}
        <div className="topbar">
          <button type="button" className="topbar-menu" onClick={() => setMenuOpen(true)} aria-label={t.web.open_menu} aria-expanded={menuOpen}>
            <MenuIcon size={20} />
          </button>
          <div className="topbar-spacer" />
          <div className="topbar-actions">
            <div className="topbar-user" onClick={() => navigate('/settings')} role="button" tabIndex={0}>
              <Avatar name={profile?.full_name} url={profile?.avatar_url} size="sm" />
              <span className="topbar-username">{profile?.full_name ?? 'Entrenador'}</span>
              <ChevronRightIcon size={14} />
            </div>
          </div>
        </div>

        <div className={`main-inner${isOverview ? ' full-width' : ''}`}>
          <Outlet />
        </div>
      </main>

      {!location.pathname.startsWith('/messages') && <FloatingChatWidget />}
    </div>
  );
}
