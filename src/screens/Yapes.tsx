// B7 Yapes recibidos por el Negocio cobrador (últimos 30 días): asignados o sin asignar. «Asignar a un Negocio» activa
// ese Negocio con el Yape (`admin_activate_business`).
import { useState } from 'react';

import { Chip, Icon, LimitNote, QueryState, Status, Table } from '../components/ui.tsx';
import { type CollectorPayment, LIST_LIMITS, PAYMENTS_DAYS } from '../lib/api.ts';
import { formatLimaDateTime, formatSoles, shortName } from '../lib/format.ts';
import { useCollectorPayments } from '../lib/queries.ts';
import { ActivateBusinessDialog } from './ActivateBusinessDialog.tsx';
import { LimaChip, PageHead } from './Layout.tsx';

const FILTERS = ['Todos', 'Sin asignar', 'Asignados'] as const;
type Filter = (typeof FILTERS)[number];

export function Yapes() {
  const payments = useCollectorPayments();
  const [filter, setFilter] = useState<Filter>('Todos');
  const [assigning, setAssigning] = useState<CollectorPayment | null>(null);
  const head = <PageHead title="Yapes recibidos" subtitle="Pagos del Negocio cobrador de YaSonó." extras={<>
    <span className="period"><Icon name="calendar" />Últimos {PAYMENTS_DAYS} días</span>
    <LimaChip />
  </>} />;

  if (!payments.data) {
    return <>{head}<QueryState error={payments.error} errorTitle="No pudimos cargar los Yapes" retry={() => void payments.refetch()} /></>;
  }
  if (!payments.data.length) {
    return <>{head}<Status type="empty" title="Sin Yapes recibidos" description="Los Pagos del Negocio cobrador aparecerán aquí." /></>;
  }

  const results = payments.data.filter((p) =>
    filter === 'Todos' || (filter === 'Asignados' ? p.assignedRequestId : !p.assignedRequestId));

  return (
    <>
      {head}
      <div className="view">
        <div className="controls">
          <div className="filters" role="group" aria-label="Filtrar Yapes">
            {FILTERS.map((state) => (
              <button key={state} type="button" aria-pressed={filter === state} onClick={() => setFilter(state)}>{state}</button>
            ))}
          </div>
        </div>
        <Table
          label="Yapes recibidos"
          columns={['Hora del Pago', 'Monto', 'Pagó', 'Asignación', 'Acción']}
          empty="No hay Yapes en esta vista."
          rows={results.map((p) => [
            p.id,
            formatLimaDateTime(p.receivedAt),
            formatSoles(p.amountCents),
            shortName(p.payerName),
            p.assignedRequestId
              ? <><Chip tone="green">Asignado</Chip><span className="assigned-name">{p.assignedBusinessName ?? '—'}</span></>
              : <Chip tone="amber">Sin asignar</Chip>,
            p.assignedRequestId
              ? '—'
              : <button type="button" className="btn secondary" onClick={() => setAssigning(p)}>Asignar a un Negocio</button>,
          ])}
        />
        <LimitNote count={payments.data.length} limit={LIST_LIMITS.payments} />
      </div>
      {assigning && <ActivateBusinessDialog payment={assigning} onClose={() => setAssigning(null)} />}
    </>
  );
}
