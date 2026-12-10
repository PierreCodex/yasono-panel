// B6 Detalle de un Negocio: estado del plan, historial (su parte del registro) y acciones con confirmación y nota
// opcional: activar con un Yape, extender por un período, regalar días y suspender o reactivar.
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';

import { Dialog, NoteField } from '../components/Dialog.tsx';
import { Chip, LimitNote, QueryState, Status, Table } from '../components/ui.tsx';
import { type Business, LIST_LIMITS, PERIODS, PERIOD_LABELS, PLAN_TONES, type PeriodId, historyRow, planLabel } from '../lib/api.ts';
import { useFeedback } from '../lib/feedback.ts';
import { formatLimaDate, formatLimaDateTime, formatSoles } from '../lib/format.ts';
import { useActions, useAdminMutation, useBusinesses } from '../lib/queries.ts';
import { api } from '../lib/supabase.ts';
import { ActivateBusinessDialog } from './ActivateBusinessDialog.tsx';
import { LimaChip, PageHead } from './Layout.tsx';

type Action = 'activate' | 'extend' | 'gift' | 'suspend' | 'reactivate';

export function BusinessDetail() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const businesses = useBusinesses();
  const history = useActions(id);
  const [open, setOpen] = useState<Action | null>(null);
  const business = businesses.data?.find((b) => b.id === id);

  if (!businesses.data) {
    return <><PageHead title="Detalle del Negocio" back /><QueryState error={businesses.error} errorTitle="No pudimos cargar el Negocio" retry={() => void businesses.refetch()} /></>;
  }
  if (!business) {
    return (
      <>
        <PageHead title="Detalle del Negocio" back />
        <Status type="empty" title="Sin datos del Negocio" description="Vuelve al directorio para buscar otro Negocio."
          action={() => navigate('/negocios')} label="Ver Negocios" />
      </>
    );
  }

  const label = planLabel(business);
  const suspended = business.status === 'suspended';
  const actions: [Action, string, string][] = [
    ['activate', 'Activar con un Yape', 'btn'],
    ['extend', 'Extender', 'btn secondary'],
    ['gift', 'Regalar días', 'btn secondary'],
    suspended ? ['reactivate', 'Reactivar', 'btn secondary'] : ['suspend', 'Suspender', 'btn secondary danger'],
  ];
  const rows = (history.data ?? []).filter((a) => a.action !== 'update_settings').map(historyRow);

  return (
    <>
      <PageHead title={business.name} back extras={<LimaChip />} />
      <div className="view">
        <div className="card plan-detail">
          <div>
            <h2>Estado del plan</h2>
            <p className="muted">Dueño · {business.ownerEmail ?? '—'}</p>
          </div>
          <Chip tone={PLAN_TONES[label]}>{label}</Chip>
          <dl className="facts">
            <div><dt>Días restantes</dt><dd>{business.daysLeft}</dd></div>
            <div><dt>Vencimiento</dt><dd>{formatLimaDate(business.endsAt)}</dd></div>
          </dl>
          <div className="plan-actions">
            {actions.map(([key, text, className]) => (
              <button key={key} type="button" className={className} onClick={() => setOpen(key)}
                disabled={suspended && (key === 'activate' || key === 'extend')}
                aria-describedby={suspended && (key === 'activate' || key === 'extend') ? 'suspended-reason' : undefined}>
                {text}
              </button>
            ))}
            {suspended && <p id="suspended-reason" className="muted">Negocio suspendido: reactívalo primero para activar o extender.</p>}
          </div>
        </div>
        <h2 className="section-label">Historial de renovaciones</h2>
        {history.data ? (
          <Table
            label="Historial de renovaciones"
            columns={['Cuándo', 'Acción', 'Período', 'Monto']}
            empty="Este Negocio todavía no tiene renovaciones."
            rows={rows.map((r) => [r.id, formatLimaDateTime(r.when), r.action, r.period, r.amountCents != null ? formatSoles(r.amountCents) : '—'])}
          />
        ) : null}
        {history.data && <LimitNote count={history.data.length} limit={LIST_LIMITS.businessActions} />}
        {history.data ? null : (
          <QueryState error={history.error} errorTitle="No pudimos cargar el historial" retry={() => void history.refetch()} />
        )}
      </div>

      {open === 'activate' && <ActivateBusinessDialog business={business} onClose={() => setOpen(null)} />}
      {open && open !== 'activate' && <PlanActionDialog action={open} business={business} onClose={() => setOpen(null)} />}
    </>
  );
}

const copy: Record<Exclude<Action, 'activate'>, { title: string; description: string; done: string; confirm: string; className?: string }> = {
  extend: { title: 'Extender', description: 'Agrega un período al plan de este Negocio y lo deja activo.', done: 'Extendió el plan', confirm: 'Extender' },
  gift: { title: 'Regalar días', description: 'Agrega días al plan como cortesía.', done: 'Regaló días', confirm: 'Regalar días' },
  suspend: { title: 'Suspender', description: 'El Negocio dejará de capturar y anunciar Pagos.', done: 'Suspendió el plan', confirm: 'Suspender', className: 'destructive' },
  reactivate: { title: 'Reactivar', description: 'El plan dejará de estar suspendido.', done: 'Reactivó el plan', confirm: 'Reactivar' },
};

function PlanActionDialog({ action, business, onClose }: {
  action: Exclude<Action, 'activate'>;
  business: Business;
  onClose: () => void;
}) {
  const feedback = useFeedback();
  const [note, setNote] = useState('');
  const [period, setPeriod] = useState<PeriodId>('1m');
  const [days, setDays] = useState('3');
  const mutation = useAdminMutation(async () => {
    const base = { businessId: business.id, note };
    if (action === 'extend') return api.extendPlan({ ...base, period });
    if (action === 'gift') return api.giftDays({ ...base, days: Number(days) });
    if (action === 'suspend') return api.suspend(base);
    return api.reactivate(base);
  });
  const c = copy[action];
  const daysValid = /^\d{1,3}$/.test(days) && Number(days) >= 1 && Number(days) <= 365;

  return (
    <Dialog
      title={c.title}
      description={c.description}
      confirmLabel={c.confirm}
      confirmClass={c.className}
      busy={mutation.isPending}
      error={mutation.error}
      disabled={action === 'gift' && !daysValid}
      onClose={onClose}
      onSubmit={() =>
        mutation.mutate(undefined, {
          onSuccess: () => {
            feedback(`${c.done} · ${business.name}`);
            onClose();
          },
        })}
    >
      <strong>{business.name}</strong>
      {action === 'extend' && (
        <label className="field">
          Período
          <select name="period" value={period} onChange={(e) => setPeriod(e.target.value as PeriodId)}>
            {PERIODS.map((p) => <option key={p} value={p}>{PERIOD_LABELS[p]}</option>)}
          </select>
        </label>
      )}
      {action === 'gift' && (
        <label className="field">
          Días para agregar
          <input name="days" type="number" min="1" max="365" step="1" required value={days} onChange={(e) => setDays(e.target.value)} />
        </label>
      )}
      <NoteField value={note} onChange={setNote} />
    </Dialog>
  );
}
