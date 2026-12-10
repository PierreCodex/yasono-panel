// B9 Registro de acciones (solo lectura): quién, qué, a qué Negocio, cuándo y la nota.
import { LimitNote, QueryState, Table } from '../components/ui.tsx';
import { LIST_LIMITS, actionLabel } from '../lib/api.ts';
import { formatLimaDateTime } from '../lib/format.ts';
import { useActions } from '../lib/queries.ts';
import { LimaChip, PageHead } from './Layout.tsx';

export function Log() {
  const actions = useActions();
  const head = <PageHead title="Registro de acciones" extras={<LimaChip />} />;
  if (!actions.data) {
    return <>{head}<QueryState error={actions.error} errorTitle="No pudimos cargar el registro" retry={() => void actions.refetch()} /></>;
  }
  return (
    <>
      {head}
      <div className="view">
        <Table
          label="Registro de acciones"
          columns={['Quién', 'Acción', 'Negocio', 'Cuándo', 'Nota']}
          empty="Todavía no hay acciones registradas."
          rows={actions.data.map((a) => [
            a.id,
            a.adminEmail ?? '—',
            actionLabel(a),
            a.businessName ?? '—',
            formatLimaDateTime(a.createdAt),
            a.note ?? '—',
          ])}
        />
        <LimitNote count={actions.data.length} limit={LIST_LIMITS.actions} />
      </div>
    </>
  );
}
