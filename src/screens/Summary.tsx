// B3 Resumen: activos, en prueba, por vencer (3 días o menos) e ingresos del mes de Lima, y acceso a la cola.
import { Link } from 'react-router';

import { Icon, type IconName, QueryState, Status } from '../components/ui.tsx';
import { formatSoles, limaMonthLabel } from '../lib/format.ts';
import { usePendingRequests, useSummary } from '../lib/queries.ts';
import { PageHead } from './Layout.tsx';

export function Summary() {
  const summary = useSummary();
  const pending = usePendingRequests();

  const head = (
    <PageHead
      title="Resumen"
      extras={<span className="period"><Icon name="calendar" />{limaMonthLabel()}</span>}
    />
  );
  if (!summary.data) {
    return (
      <>
        {head}
        {summary.data === null
          ? <Status type="empty" title="Sin actividad todavía" description="Aquí verás los Negocios, los ingresos y las solicitudes pendientes." />
          : <QueryState error={summary.error} errorTitle="No pudimos cargar el resumen" retry={() => void summary.refetch()} />}
      </>
    );
  }

  const s = summary.data;
  const metrics: [string, string | number, IconName][] = [
    ['Activos', s.activeCount, 'store'],
    ['En prueba', s.trialCount, 'clock'],
    ['Por vencer · 3 días o menos', s.expiringCount, 'calendar'],
    ['Ingresos del mes', formatSoles(s.revenueMonthCents), 'wallet'],
  ];
  const count = pending.data?.length;

  return (
    <>
      {head}
      <div className="view">
        <div className="kpis">
          {metrics.map(([label, value, icon]) => (
            <article className="kpi" key={label}>
              <div className="khead">{label}<Icon name={icon} /></div>
              <strong>{value}</strong>
            </article>
          ))}
        </div>
        <section className="queue-link card">
          <span className="queue-icon"><Icon name="receipt" /></span>
          <div>
            <h2>Solicitudes pendientes</h2>
            <p>
              {count == null
                ? pending.error ? 'No pudimos contar las solicitudes' : 'Contando…'
                : `${count} ${count === 1 ? 'solicitud por revisar' : 'solicitudes por revisar'}`}
            </p>
          </div>
          <Link className="btn" to="/solicitudes">Ver solicitudes <span aria-hidden="true">→</span></Link>
        </section>
      </div>
    </>
  );
}
