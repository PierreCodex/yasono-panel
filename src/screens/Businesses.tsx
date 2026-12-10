// B5 Negocios: búsqueda por Negocio o correo del Dueño y filtros por estado (activo, prueba, por vencer, vencido,
// suspendido). Días restantes y vencimiento los calcula el servidor en días de Lima.
import { useState } from 'react';

import { BusinessLink, Chip, Icon, QueryState, Status, Table } from '../components/ui.tsx';
import { PLAN_LABELS, PLAN_TONES, type PlanLabel, matchesPlanFilter, planLabel } from '../lib/api.ts';
import { formatLimaDate, normalizeSearch } from '../lib/format.ts';
import { useBusinesses } from '../lib/queries.ts';
import { PageHead } from './Layout.tsx';

type Filter = 'Todos' | PlanLabel;

export function Businesses() {
  const businesses = useBusinesses();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('Todos');
  const head = <PageHead title="Negocios" />;

  if (!businesses.data) {
    return <>{head}<QueryState error={businesses.error} errorTitle="No pudimos cargar los Negocios" retry={() => void businesses.refetch()} /></>;
  }
  if (!businesses.data.length) {
    return <>{head}<Status type="empty" title="Todavía no hay Negocios" description="Los Negocios registrados aparecerán aquí." /></>;
  }

  const q = normalizeSearch(query.trim());
  const results = businesses.data.filter((b) =>
    matchesPlanFilter(b, filter) && normalizeSearch(`${b.name} ${b.ownerEmail ?? ''}`).includes(q));

  return (
    <>
      {head}
      <div className="view">
        <div className="controls">
          <label className="searchbox">
            <Icon name="search" />
            <input type="search" aria-label="Buscar Negocio o Dueño" placeholder="Buscar Negocio o Dueño" value={query}
              onChange={(e) => setQuery(e.target.value)} />
          </label>
          <div className="filters" role="group" aria-label="Filtrar por estado">
            {(['Todos', ...PLAN_LABELS] as Filter[]).map((state) => (
              <button key={state} type="button" aria-pressed={filter === state} onClick={() => setFilter(state)}>{state}</button>
            ))}
          </div>
        </div>
        <Table
          label="Directorio de Negocios"
          columns={['Negocio', 'Dueño', 'Estado', 'Días restantes', 'Vencimiento']}
          empty="No encontramos Negocios con esos filtros."
          rows={results.map((b) => {
            const label = planLabel(b);
            return [
              b.id,
              <BusinessLink id={b.id} name={b.name} />,
              b.ownerEmail ?? '—',
              <>
                <Chip tone={PLAN_TONES[label]}>{label}</Chip>
                {b.hasPendingRequest && <span className="assigned-name">Solicitud pendiente</span>}
              </>,
              b.daysLeft,
              formatLimaDate(b.endsAt),
            ];
          })}
        />
      </div>
    </>
  );
}
