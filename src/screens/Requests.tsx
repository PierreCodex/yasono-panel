// B4 Solicitudes de activación (pantalla del día a día): cada solicitud junto a su Yape candidato del Negocio cobrador
// («✓ Coincide», «No coincide» o «Sin Yape todavía»). Activar, Rechazar con motivo y Elegir otro Yape.
// El código que escribió el Dueño nunca llega al panel: la coincidencia la calcula el servidor.
import { useState } from 'react';

import { Dialog, NoteField } from '../components/Dialog.tsx';
import { BusinessLink, Chip, LimitNote, MatchChip, QueryState, Status, yapeLine } from '../components/ui.tsx';
import {
  type ActivationRequest,
  type CollectorPayment,
  LIST_LIMITS,
  PERIOD_LABELS,
  requestActivation,
} from '../lib/api.ts';
import { useFeedback } from '../lib/feedback.ts';
import { formatLimaDateTime, formatSoles, shortName } from '../lib/format.ts';
import { useAdminMutation, useCollectorPayments, usePendingRequests } from '../lib/queries.ts';
import { api } from '../lib/supabase.ts';
import { LimaChip, PageHead } from './Layout.tsx';

type Open = { kind: 'activate' | 'reject' | 'choose'; request: ActivationRequest } | null;

export function Requests() {
  const requests = usePendingRequests();
  const [chosen, setChosen] = useState<Record<string, CollectorPayment>>({});
  const [open, setOpen] = useState<Open>(null);
  const count = requests.data?.length;

  const head = (
    <PageHead
      title="Solicitudes de activación"
      subtitle="Revisa el monto de cada solicitud con su Yape candidato."
      extras={<>
        {count != null && <Chip tone="amber">{count} {count === 1 ? 'pendiente' : 'pendientes'}</Chip>}
        <LimaChip />
      </>}
    />
  );

  // Los diálogos se dibujan en todas las ramas: si el sondeo de 30 s vacía la cola, una acción en curso no se corta.
  const dialogs = (
    <>
      {open?.kind === 'activate' && (
        <ActivateDialog request={open.request} chosen={chosen[open.request.id] ?? null} onClose={() => setOpen(null)}
          onDone={() => setChosen(({ [open.request.id]: _, ...rest }) => rest)} />
      )}
      {open?.kind === 'reject' && <RejectDialog request={open.request} onClose={() => setOpen(null)} />}
      {open?.kind === 'choose' && (
        <ChooseDialog
          request={open.request}
          current={chosen[open.request.id] ?? null}
          onClose={() => setOpen(null)}
          onChoose={(payment) => setChosen((all) => ({ ...all, [open.request.id]: payment }))}
        />
      )}
    </>
  );

  if (!requests.data) {
    return <>{head}<QueryState error={requests.error} errorTitle="No pudimos cargar las solicitudes" retry={() => void requests.refetch()} />{dialogs}</>;
  }
  if (!requests.data.length) {
    return <>{head}<Status type="empty" title="Sin solicitudes pendientes" description="Los códigos que envíen los Dueños aparecerán aquí." />{dialogs}</>;
  }

  return (
    <>
      {head}
      <div className="requests view">
        {requests.data.map((request) => {
          const manual = chosen[request.id] ?? null;
          const candidate = manual ?? request.candidate;
          const matches = manual ? manual.amountCents === request.amountCents : request.match === 'match';
          return (
            <article className="request card" key={request.id} aria-label={`Solicitud de ${request.businessName}`}>
              <div className="request-grid">
                <div className="request-side">
                  <p className="eyebrow">Solicitud del Negocio</p>
                  <BusinessLink id={request.businessId} name={request.businessName} />
                  <dl className="facts">
                    <div><dt>Período</dt><dd>{PERIOD_LABELS[request.period]}</dd></div>
                    <div><dt>Monto esperado</dt><dd>{formatSoles(request.amountCents)}</dd></div>
                    <div><dt>Hora de envío</dt><dd>{formatLimaDateTime(request.createdAt)}</dd></div>
                  </dl>
                </div>
                <div className={`candidate ${candidate && matches ? 'matched' : ''}`}>
                  <div className="candidate-head">
                    <p className="eyebrow">{manual ? 'Yape elegido' : 'Yape candidato'}</p>
                    {candidate ? <MatchChip matches={matches} /> : <Chip tone="amber">Sin Yape todavía</Chip>}
                  </div>
                  {candidate ? (
                    <>
                      <div className="pay-name">
                        <img src="/yape.png" alt="" width="28" height="28" />
                        <strong>{formatSoles(candidate.amountCents)}</strong>
                      </div>
                      <dl className="facts">
                        <div><dt>Pagó</dt><dd>{shortName(candidate.payerName)}</dd></div>
                        <div><dt>Hora del Pago</dt><dd>{formatLimaDateTime(candidate.receivedAt)}</dd></div>
                      </dl>
                    </>
                  ) : (
                    <p className="muted no-candidate">Selecciona un Yape recibido para revisar esta solicitud.</p>
                  )}
                </div>
              </div>
              <div className="request-actions">
                <button type="button" className="btn secondary danger" onClick={() => setOpen({ kind: 'reject', request })}>Rechazar</button>
                <button type="button" className="btn secondary" onClick={() => setOpen({ kind: 'choose', request })}>Elegir otro Yape</button>
                <button type="button" className="btn" onClick={() => setOpen({ kind: 'activate', request })}>Activar</button>
              </div>
            </article>
          );
        })}
        <LimitNote count={requests.data.length} limit={LIST_LIMITS.requests} />
      </div>
      {dialogs}
    </>
  );
}

function ActivateDialog({ request, chosen, onClose, onDone }: {
  request: ActivationRequest;
  chosen: CollectorPayment | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const feedback = useFeedback();
  const [note, setNote] = useState('');
  const mutation = useAdminMutation(api.activateRequest);
  const decision = requestActivation(request, chosen);
  const { forced } = decision;

  return (
    <Dialog
      title={forced ? 'Activar sin coincidencia' : '¿Activar este plan?'}
      forced={forced}
      description={
        !forced
          ? 'Se asociará este Yape al Negocio y se activará el período solicitado.'
          : chosen
            ? 'El Yape elegido no coincide con el monto de la solicitud. Se asociará ese Yape y la activación quedará registrada con tu nota.'
            : 'No hay un Yape confirmado que coincida con el monto y el código de esta solicitud. El plan se activará sin asociar un Yape y la acción quedará registrada con tu nota.'
      }
      confirmLabel={forced ? 'Activar sin coincidencia' : 'Activar plan'}
      confirmClass={forced ? 'force-button' : ''}
      busy={mutation.isPending}
      error={mutation.error}
      onClose={onClose}
      onSubmit={() => {
        if (forced && !note.trim()) return;
        mutation.mutate(
          { requestId: request.id, paymentId: decision.paymentId, force: forced, note },
          {
            onSuccess: () => {
              feedback(`${forced ? 'Plan activado sin coincidencia' : 'Plan activado'} · ${request.businessName}`);
              onDone();
              onClose();
            },
          },
        );
      }}
    >
      <strong>{request.businessName}</strong>
      <div className="dialog-summary">
        {decision.shown && <div>{yapeLine(decision.shown)}</div>}
        <div>Período solicitado · {PERIOD_LABELS[request.period]} · {formatSoles(request.amountCents)}</div>
      </div>
      <NoteField value={note} onChange={setNote} required={forced} />
    </Dialog>
  );
}

const DEFAULT_REASON = 'No encontramos un Yape con ese código y monto';

function RejectDialog({ request, onClose }: { request: ActivationRequest; onClose: () => void }) {
  const feedback = useFeedback();
  const [reason, setReason] = useState(DEFAULT_REASON);
  const mutation = useAdminMutation(api.rejectRequest);
  return (
    <Dialog
      title="Rechazar"
      description="El Dueño verá el motivo y podrá revisar su código."
      confirmLabel="Rechazar"
      confirmClass="destructive"
      busy={mutation.isPending}
      error={mutation.error}
      onClose={onClose}
      onSubmit={() => {
        if (!reason.trim()) return;
        mutation.mutate(
          { requestId: request.id, reason },
          {
            onSuccess: () => {
              feedback(`Solicitud rechazada · ${request.businessName}`);
              onClose();
            },
          },
        );
      }}
    >
      <strong>{request.businessName}</strong>
      <div className="dialog-summary">
        <div>Período solicitado · {PERIOD_LABELS[request.period]} · {formatSoles(request.amountCents)}</div>
      </div>
      <label className="field">
        Motivo del rechazo
        <textarea
          name="reason"
          maxLength={200}
          required
          value={reason}
          onChange={(event) => {
            event.target.setCustomValidity(event.target.value.trim() ? '' : 'Escribe el motivo del rechazo.');
            setReason(event.target.value);
          }}
        />
      </label>
    </Dialog>
  );
}

/** Yapes del cobrador que aún no activaron nada, para elegir o asignar. */
export function UnassignedYapes({ value, onChange }: { value: number | null; onChange: (p: CollectorPayment) => void }) {
  const payments = useCollectorPayments();
  if (!payments.data) {
    return <QueryState error={payments.error} errorTitle="No pudimos cargar los Yapes" retry={() => void payments.refetch()} />;
  }
  const free = payments.data.filter((p) => !p.assignedRequestId);
  return (
    <fieldset className="choice-list">
      <legend>Yapes sin asignar</legend>
      {free.length ? free.map((p) => (
        <label key={p.id} className="choice">
          <input type="radio" name="yape" required value={p.id} checked={value === p.id} onChange={() => onChange(p)} />
          <span><strong>{formatSoles(p.amountCents)}</strong> · {shortName(p.payerName)} · {formatLimaDateTime(p.receivedAt)}</span>
        </label>
      )) : <p className="muted">No hay Yapes sin asignar.</p>}
    </fieldset>
  );
}

function ChooseDialog({ request, current, onClose, onChoose }: {
  request: ActivationRequest;
  current: CollectorPayment | null;
  onClose: () => void;
  onChoose: (payment: CollectorPayment) => void;
}) {
  const feedback = useFeedback();
  const [picked, setPicked] = useState<CollectorPayment | null>(current);
  return (
    <Dialog
      title="Elegir otro Yape"
      description="Elige un Yape sin asignar para revisar la coincidencia."
      confirmLabel="Revisar coincidencia"
      disabled={!picked}
      onClose={onClose}
      onSubmit={() => {
        if (!picked) return;
        onChoose(picked);
        feedback('Yape candidato actualizado');
        onClose();
      }}
    >
      <strong>{request.businessName}</strong>
      <div className="dialog-summary">
        <div>Período solicitado · {PERIOD_LABELS[request.period]} · {formatSoles(request.amountCents)}</div>
      </div>
      <UnassignedYapes value={picked?.id ?? null} onChange={setPicked} />
    </Dialog>
  );
}
