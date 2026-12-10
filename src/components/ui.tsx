// Piezas del diseño aprobado (`prototipo-v3/panel.html`, PR #40): íconos, marca, chips, estados, tablas y enlaces.
import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { type CandidatePayment, type PanelError, toPanelError } from '../lib/api.ts';
import { formatLimaDateTime, formatSoles, initials, shortName } from '../lib/format.ts';
import { useSignOut } from '../lib/session.ts';

const art = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  store: <path d="M3 10l2-6h14l2 6M3 10c0 4 5 4 6 1 1 3 5 3 6 0 1 3 6 3 6-1M5 13v7h14v-7M9 20v-5h5v5" />,
  wallet: <><path d="M19 7V4H5a2 2 0 0 0 0 4h15v12H5a2 2 0 0 1-2-2V6m17 6h-5v5h5" /><circle cx="17" cy="14.5" r=".6" /></>,
  receipt: <path d="M5 3l2 1 3-1 2 1 2-1 3 1 2-1v18l-3-2-2 2-3-2-3 2-2-2-2 2zM8 8h8M8 12h6" />,
  settings: <><path d="M3 7h7m4 0h7M3 17h11m4 0h3" /><circle cx="12" cy="7" r="2.5" /><circle cx="16" cy="17" r="2.5" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M7 3v4m10-4v4M3 10h18" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="M16 16l5 5" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l4 2" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  alert: <><circle cx="12" cy="12" r="9" /><path d="M12 7v6m0 3h.01" /></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="3" /><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" /></>,
};

export type IconName = keyof typeof art;

export function Icon({ name }: { name: IconName }) {
  return <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">{art[name]}</svg>;
}

export function Brand() {
  return (
    <div className="brand">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <rect width="40" height="40" rx="12" fill="#b9f26b" />
        <path d="M9 19v3m5-9v15m6-20v24m6-18v12m5-8v4" stroke="#14532D" strokeWidth="3" strokeLinecap="round" />
      </svg>
      YaSonó
    </div>
  );
}

export type Tone = 'green' | 'blue' | 'amber' | 'red' | 'gray';

export function Chip({ children, tone = 'gray' }: { children: ReactNode; tone?: Tone }) {
  return <span className={`chip ${tone}`}>{children}</span>;
}

export function MatchChip({ matches }: { matches: boolean }) {
  return <Chip tone={matches ? 'green' : 'red'}>{matches ? '✓ Coincide' : 'No coincide'}</Chip>;
}

type StatusProps = {
  type: 'empty' | 'error' | 'loading' | 'confirmed';
  title: string;
  description?: string;
  action?: () => void;
  label?: string;
};

export function Status({ type, title, description, action, label }: StatusProps) {
  const icon = ({ empty: 'receipt', error: 'alert', confirmed: 'check' } as const)[type as 'empty'];
  return (
    <div className={`status card ${type}`} role={type === 'error' ? 'alert' : 'status'}>
      <span className="status-icon">{icon ? <Icon name={icon} /> : <span className="spinner" aria-hidden="true" />}</span>
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action && <button type="button" className="btn secondary" onClick={action}>{label}</button>}
    </div>
  );
}

/**
 * Estado de carga o de error de una consulta, con «Reintentar» (nunca para un permiso). Con la sesión vencida,
 * «Volver a entrar» cierra la sesión y lleva a «Entrar con Google».
 */
export function QueryState({ error, loadingTitle = 'Cargando…', errorTitle, retry }: {
  error: unknown;
  loadingTitle?: string;
  errorTitle: string;
  retry: () => void;
}) {
  const signOut = useSignOut();
  if (!error) return <Status type="loading" title={loadingTitle} />;
  const e: PanelError = toPanelError(error);
  if (e.kind === 'auth') {
    return <Status type="error" title={errorTitle} description={e.message} action={() => void signOut()} label="Volver a entrar" />;
  }
  return (
    <Status
      type="error"
      title={errorTitle}
      description={e.message}
      action={e.kind === 'denied' ? undefined : retry}
      label="Reintentar"
    />
  );
}

export function Table({ columns, rows, label, empty }: {
  columns: string[];
  rows: [key: string | number, ...cells: ReactNode[]][];
  label: string;
  empty: string;
}) {
  if (!rows.length) return <Status type="empty" title={empty} />;
  return (
    <div className="tablebox">
      <table aria-label={label}>
        <thead>
          <tr>{columns.map((col) => <th key={col} scope="col">{col}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map(([key, ...cells]) => (
            <tr key={key}>
              {cells.map((cell, i) => (
                <td key={columns[i]}>
                  <span className="mobile-label" aria-hidden="true">{columns[i]}</span>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function BusinessLink({ id, name }: { id: string; name: string }) {
  return (
    <Link className="business-link" to={`/negocios/${id}`}>
      <span className="monogram" aria-hidden="true">{initials(name)}</span>
      {name}
    </Link>
  );
}

/** Un Yape en una línea: «S/ 20.00 · Lucía R. · 10 dic · 10:42». */
export function yapeLine(p: CandidatePayment): string {
  return `${formatSoles(p.amountCents)} · ${shortName(p.payerName)} · ${formatLimaDateTime(p.receivedAt)}`;
}

/** Aviso cuando una lista llegó al tope que pide el panel (el servidor no manda más). */
export function LimitNote({ count, limit }: { count: number; limit: number }) {
  if (count < limit) return null;
  return <p className="muted list-limit" role="note">Mostrando los últimos {limit}.</p>;
}

export function Feedback({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <div className="feedback" role="status">
      <Icon name="check" />
      {text}
      <button className="close" type="button" aria-label="Cerrar confirmación" onClick={onClose}>×</button>
    </div>
  );
}
