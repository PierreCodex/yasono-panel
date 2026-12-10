// «Activar con un Yape» (detalle del Negocio) y «Asignar a un Negocio» (Yapes recibidos): `admin_activate_business`.
// Si el monto del Yape no es el precio del período, pide una confirmación aparte y una nota (`p_force`). El servidor
// vuelve a validar todo (Yape del cobrador sin usar, monto, Negocio suspendido).
import { useState } from 'react';

import { Dialog, NoteField } from '../components/Dialog.tsx';
import { MatchChip, QueryState, yapeLine } from '../components/ui.tsx';
import {
  type Business,
  type CollectorPayment,
  PERIODS,
  PERIOD_LABELS,
  type PeriodId,
  businessActivation,
  priceFor,
  toPanelError,
} from '../lib/api.ts';
import { useFeedback } from '../lib/feedback.ts';
import { formatSoles } from '../lib/format.ts';
import { useAdminMutation, useBusinesses, usePlanSettings } from '../lib/queries.ts';
import { api } from '../lib/supabase.ts';
import { UnassignedYapes } from './Requests.tsx';

export function ActivateBusinessDialog({ business, payment, onClose }: {
  /** Desde el detalle: el Negocio fijo; se elige el Yape. */
  business?: Business;
  /** Desde Yapes recibidos: el Yape fijo; se elige el Negocio. */
  payment?: CollectorPayment;
  onClose: () => void;
}) {
  const feedback = useFeedback();
  const settings = usePlanSettings();
  const businesses = useBusinesses();
  const mutation = useAdminMutation(api.activateBusiness);
  const [yape, setYape] = useState<CollectorPayment | null>(payment ?? null);
  const [businessId, setBusinessId] = useState(business?.id ?? '');
  const [period, setPeriod] = useState<PeriodId>('1m');
  const [forceConfirmed, setForceConfirmed] = useState(false);
  const [note, setNote] = useState('');

  const fromDetail = !payment;
  const target = business ?? businesses.data?.find((b) => b.id === businessId);
  const price = settings.data ? priceFor(settings.data, period) : null;
  const { amountMatches, needsForce, forced } = businessActivation(yape?.amountCents ?? null, price, forceConfirmed);
  const collectorId = settings.data?.collectorBusinessId ?? null;

  const title = forced ? 'Activar sin coincidencia' : fromDetail ? 'Activar con un Yape' : 'Asignar Yape';
  const description = forced
    ? 'El monto del Yape elegido no coincide con el precio del período. Se asociará ese Yape y la activación quedará registrada con tu nota.'
    : fromDetail
      ? 'Elige el Pago y el período que se activará.'
      : 'El Pago quedará asociado al Negocio elegido y se activará el período.';

  return (
    <Dialog
      title={title}
      description={description}
      forced={forced}
      confirmLabel={forced ? 'Activar sin coincidencia' : needsForce ? 'Continuar' : fromDetail ? 'Activar plan' : 'Asignar Pago'}
      confirmClass={forced ? 'force-button' : ''}
      disabled={!yape || !target || price == null}
      busy={mutation.isPending}
      error={mutation.error}
      onClose={onClose}
      onBack={forced ? () => setForceConfirmed(false) : undefined}
      onSubmit={() => {
        if (!yape || !target) return;
        if (needsForce && !forceConfirmed) {
          mutation.reset();
          setForceConfirmed(true);
          return;
        }
        if (forced && !note.trim()) return;
        mutation.mutate(
          { businessId: target.id, period, paymentId: yape.id, force: forced, note },
          {
            onSuccess: () => {
              const what = forced ? 'Plan activado sin coincidencia' : fromDetail ? 'Plan activado' : 'Pago asignado';
              feedback(`${what} · ${target.name}`);
              onClose();
            },
            onError: (error) => {
              // 22023 sin forzar puede ser un precio que cambió: se releen los precios y, si ya no coincide, el admin
              // puede seguir al paso forzado.
              if (!forced && toPanelError(error).code === '22023') void settings.refetch();
            },
          },
        );
      }}
    >
      {target && fromDetail && <strong>{target.name}</strong>}
      {(forced || !fromDetail) && yape && (
        <div className="dialog-summary">
          <div>{yapeLine(yape)}</div>
          {forced && price != null && <div>Período elegido · {PERIOD_LABELS[period]} · {formatSoles(price)}</div>}
          {forced && target && !fromDetail && <div>Negocio · {target.name}</div>}
        </div>
      )}
      {!forced && (
        <>
          {fromDetail && <UnassignedYapes value={yape?.id ?? null} onChange={setYape} />}
          {!fromDetail && (
            businesses.data ? (
              <label className="field">
                Negocio
                <select name="business" value={businessId} required onChange={(e) => setBusinessId(e.target.value)}>
                  <option value="" disabled>Selecciona un Negocio</option>
                  {/* Sin el cobrador; los suspendidos se ven pero no se eligen (el servidor los rechaza). */}
                  {businesses.data.filter((b) => b.id !== collectorId).map((b) => (
                    <option key={b.id} value={b.id} disabled={b.status === 'suspended'}>
                      {b.status === 'suspended' ? `${b.name} (suspendido: reactívalo primero)` : b.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <QueryState error={businesses.error} errorTitle="No pudimos cargar los Negocios" retry={() => void businesses.refetch()} />
            )
          )}
          {settings.data ? (
            <>
              <label className="field">
                Período
                <select name="period" value={period} onChange={(e) => setPeriod(e.target.value as PeriodId)}>
                  {PERIODS.map((p) => <option key={p} value={p}>{PERIOD_LABELS[p]}</option>)}
                </select>
              </label>
              <div className="compare-amount" aria-live="polite">
                <span>Precio del período <strong>{price != null ? formatSoles(price) : '—'}</strong></span>
                {yape && <MatchChip matches={amountMatches} />}
              </div>
            </>
          ) : (
            <QueryState error={settings.error} errorTitle="No pudimos cargar los precios" retry={() => void settings.refetch()} />
          )}
        </>
      )}
      {(forced || !needsForce) && <NoteField value={note} onChange={setNote} required={forced} />}
    </Dialog>
  );
}
