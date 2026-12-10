// Marco del panel (escritorio y móvil): barra lateral con la cola y su contador, barra superior con «Salir» y el
// encabezado de cada pantalla con la confirmación de la última acción.
import type { Session } from '@supabase/supabase-js';
import { type ReactNode, createContext, useContext, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';

import { Brand, Feedback, Icon, type IconName } from '../components/ui.tsx';
import { FeedbackContext } from '../lib/feedback.ts';
import { usePendingRequests } from '../lib/queries.ts';
import { SignOutButton } from './Auth.tsx';

const routes: [path: string, label: string, icon: IconName][] = [
  ['/resumen', 'Resumen', 'grid'],
  ['/solicitudes', 'Solicitudes', 'receipt'],
  ['/negocios', 'Negocios', 'store'],
  ['/yapes', 'Yapes recibidos', 'wallet'],
  ['/configuracion', 'Configuración', 'settings'],
  ['/registro', 'Registro de acciones', 'clock'],
];

const crumbs: Record<string, string> = {
  resumen: 'Resumen',
  solicitudes: 'Solicitudes de activación',
  negocios: 'Negocios',
  yapes: 'Yapes recibidos',
  configuracion: 'Configuración',
  registro: 'Registro de acciones',
};

const FeedbackText = createContext<[string, () => void]>(['', () => undefined]);

export function Layout({ session }: { session: Session }) {
  const location = useLocation();
  const [feedback, setFeedback] = useState('');
  const pending = usePendingRequests();
  const count = pending.data?.length;

  useEffect(() => {
    setFeedback('');
    window.scrollTo(0, 0);
  }, [location.pathname]);

  const [, first, second] = location.pathname.split('/');
  const crumb = first === 'negocios' && second ? 'Detalle del Negocio' : crumbs[first ?? ''] ?? 'Resumen';
  const meta = session.user.user_metadata as { full_name?: string; name?: string } | undefined;
  const who = meta?.full_name ?? meta?.name ?? session.user.email ?? 'Admin';

  return (
    <FeedbackContext.Provider value={setFeedback}>
      <FeedbackText.Provider value={[feedback, () => setFeedback('')]}>
        <aside className="sidebar">
          <Brand />
          <nav className="nav" aria-label="Panel de administración">
            {routes.map(([path, label, icon]) => (
              <NavLink key={path} to={path}>
                <Icon name={icon} />
                {label}
                {path === '/solicitudes' && count != null && (
                  <span className="badge" aria-label={`${count} pendientes`}>{count}</span>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="profile">
            <span className="avatar" aria-hidden="true">{who.charAt(0).toUpperCase()}</span>
            <div>
              <strong>{who}</strong>
              <small>Administración</small>
            </div>
          </div>
        </aside>
        <div className="workspace">
          <header className="topbar">
            <span className="crumb">Panel <span aria-hidden="true">/</span> <strong>{crumb}</strong></span>
            <div className="toolbar"><SignOutButton /></div>
          </header>
          <main>
            <Outlet />
          </main>
        </div>
      </FeedbackText.Provider>
    </FeedbackContext.Provider>
  );
}

/** Encabezado de cada pantalla: título, extras (chips) y la confirmación de la última acción. */
export function PageHead({ title, subtitle, extras, back }: {
  title: string;
  subtitle?: string;
  extras?: ReactNode;
  back?: boolean;
}) {
  const [feedback, clear] = useContext(FeedbackText);
  useEffect(() => {
    document.title = `${title} · YaSonó`;
  }, [title]);
  return (
    <>
      {back && <Link className="textbtn back-link" to="/negocios">← Negocios</Link>}
      <div className="section-head">
        <div>
          <h1>{title}</h1>
          {subtitle && <p className="muted">{subtitle}</p>}
        </div>
        {extras}
      </div>
      {feedback && <Feedback text={feedback} onClose={clear} />}
    </>
  );
}

export function LimaChip() {
  return <span className="period lima"><Icon name="clock" />Hora de Lima</span>;
}
