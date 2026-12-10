// B8 Configuración: precios de 1 mes, 3 meses y 1 año, días de prueba, número, titular y QR del Yape de cobro, y el
// Negocio cobrador. Se envían solo los campos que cambian, después de confirmar. Un valor que el servidor rechaza
// (23514) vuelve como error en su campo, sin cerrar el formulario.
// El QR sigue siendo una dirección https:// (Story 7.3a: sin bucket); aquí se pega y se previsualiza.
import { type InputHTMLAttributes, useState } from 'react';

import { Dialog } from '../components/Dialog.tsx';
import { QueryState, Status } from '../components/ui.tsx';
import {
  type PlanSettings,
  type SettingsField,
  type SettingsForm,
  settingsChanges,
  toPanelError,
} from '../lib/api.ts';
import { useFeedback } from '../lib/feedback.ts';
import { centsToInput, formatSoles, formatYapePhone } from '../lib/format.ts';
import { useAdminMutation, useBusinesses, usePlanSettings } from '../lib/queries.ts';
import { api } from '../lib/supabase.ts';
import { PageHead } from './Layout.tsx';

export function Settings() {
  const settings = usePlanSettings();
  const head = <PageHead title="Configuración" />;
  if (!settings.data) {
    return (
      <>
        {head}
        {settings.data === null
          ? <Status type="error" title="No pudimos cargar la configuración" description="El servidor no devolvió la configuración del plan." action={() => void settings.refetch()} label="Reintentar" />
          : <QueryState error={settings.error} errorTitle="No pudimos cargar la configuración" retry={() => void settings.refetch()} />}
      </>
    );
  }
  return <>{head}<SettingsFormView key={settings.data.updatedAt ?? 'x'} current={settings.data} /></>;
}

const formOf = (s: PlanSettings): SettingsForm => ({
  price1m: centsToInput(s.price1mCents),
  price3m: centsToInput(s.price3mCents),
  price1y: centsToInput(s.price1yCents),
  trialDays: String(s.trialDays),
  yapePhone: s.yapePhone ? formatYapePhone(s.yapePhone) : '',
  yapeHolder: s.yapeHolder ?? '',
  yapeQrUrl: s.yapeQrUrl ?? '',
  collectorBusinessId: s.collectorBusinessId ?? '',
});

function SettingsFormView({ current }: { current: PlanSettings }) {
  const feedback = useFeedback();
  const businesses = useBusinesses();
  const [form, setForm] = useState<SettingsForm>(() => formOf(current));
  const [errors, setErrors] = useState<Partial<Record<SettingsField, string>>>({});
  const [confirm, setConfirm] = useState<Record<string, string | number | null> | null>(null);
  const [unchanged, setUnchanged] = useState(false);
  const mutation = useAdminMutation(api.updateSettings);

  const set = (field: SettingsField) => (value: string) => {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors(({ [field]: _, ...rest }) => rest);
    setUnchanged(false);
  };

  const field = (name: SettingsField, label: string, props: InputHTMLAttributes<HTMLInputElement> = {}, className = '') => (
    <label className={`field ${className}`.trim()}>
      {label}
      <input
        name={name}
        value={form[name]}
        aria-invalid={errors[name] ? true : undefined}
        aria-describedby={errors[name] ? `${name}-error` : undefined}
        onChange={(e) => set(name)(e.target.value)}
        {...props}
      />
      {errors[name] && <span id={`${name}-error`} className="field-error">{errors[name]}</span>}
    </label>
  );

  const collectorName = (id: string) => businesses.data?.find((b) => b.id === id)?.name ?? (id ? 'Negocio elegido' : 'Sin configurar');

  return (
    <div className="view">
      {!current.yapePhone && (
        <Status type="empty" title="Falta configurar el cobro" description="Completa los precios y los datos de Yape." />
      )}
      <form
        className="settings card"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const result = settingsChanges(form, current);
          setErrors(result.errors);
          if (Object.keys(result.errors).length) return;
          if (!Object.keys(result.changes).length) {
            setUnchanged(true);
            return;
          }
          mutation.reset();
          setConfirm(result.changes);
        }}
      >
        <fieldset>
          <legend>Precios del plan</legend>
          <div className="fields">
            {field('price1m', '1 mes (S/)', { inputMode: 'decimal', required: true })}
            {field('price3m', '3 meses (S/)', { inputMode: 'decimal', required: true })}
            {field('price1y', '1 año (S/)', { inputMode: 'decimal', required: true })}
          </div>
          {field('trialDays', 'Días de prueba', { type: 'number', min: 0, max: 365, step: 1, required: true }, 'short')}
        </fieldset>
        <fieldset>
          <legend>Cobro por Yape</legend>
          <div className="fields">
            {field('yapePhone', 'Número de Yape', { type: 'tel', inputMode: 'tel', autoComplete: 'off' })}
            {field('yapeHolder', 'Titular', { maxLength: 60 })}
          </div>
          {field('yapeQrUrl', 'Imagen del QR (dirección https://)', { type: 'url', inputMode: 'url', placeholder: 'https://…' })}
          {/^https:\/\/\S+$/i.test(form.yapeQrUrl.trim()) && (
            <img className="preview" src={form.yapeQrUrl.trim()} alt="Vista previa de la imagen del QR" />
          )}
          <label className="field">
            Negocio cobrador
            <select
              name="collectorBusinessId"
              value={form.collectorBusinessId}
              aria-invalid={errors.collectorBusinessId ? true : undefined}
              onChange={(e) => set('collectorBusinessId')(e.target.value)}
            >
              <option value="">Sin configurar</option>
              {businesses.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              {form.collectorBusinessId && !businesses.data?.some((b) => b.id === form.collectorBusinessId) && (
                <option value={form.collectorBusinessId}>{collectorName(form.collectorBusinessId)}</option>
              )}
            </select>
            {errors.collectorBusinessId && <span className="field-error">{errors.collectorBusinessId}</span>}
          </label>
        </fieldset>
        {unchanged && <p className="muted" role="status">No hay cambios para guardar.</p>}
        <button className="btn" type="submit">Guardar cambios</button>
      </form>

      {confirm && (
        <Dialog
          title="Guardar cambios"
          description="Los nuevos datos se mostrarán al renovar el plan."
          confirmLabel="Confirmar cambios"
          busy={mutation.isPending}
          error={mutation.error && toPanelError(mutation.error).kind !== 'field' ? mutation.error : null}
          onClose={() => setConfirm(null)}
          onSubmit={() =>
            mutation.mutate(confirm, {
              onSuccess: () => {
                feedback('Configuración guardada');
                setConfirm(null);
              },
              onError: (error) => {
                const e = toPanelError(error);
                if (e.kind === 'field' && e.field) {
                  setErrors((all) => ({ ...all, [e.field as SettingsField]: e.message }));
                  setConfirm(null);
                }
              },
            })}
        >
          {confirm.collector_business_id === null && (
            <p className="force-notice" role="alert">
              Sin Negocio cobrador, ninguna solicitud podrá coincidir con un Yape y «Yapes recibidos» quedará vacío.
            </p>
          )}
          <dl className="facts dialog-summary">
            {Object.entries(confirm).map(([key, value]) => (
              <div key={key}>
                <dt>{SUMMARY_LABELS[key] ?? key}</dt>
                <dd>{summaryValue(key, value, collectorName)}</dd>
              </div>
            ))}
          </dl>
        </Dialog>
      )}
    </div>
  );
}

const SUMMARY_LABELS: Record<string, string> = {
  price_1m_cents: '1 mes',
  price_3m_cents: '3 meses',
  price_1y_cents: '1 año',
  trial_days: 'Días de prueba',
  yape_phone: 'Número de Yape',
  yape_holder: 'Titular',
  yape_qr_url: 'Imagen del QR',
  collector_business_id: 'Negocio cobrador',
};

function summaryValue(key: string, value: string | number | null, collectorName: (id: string) => string): string {
  if (value == null) return 'Sin configurar';
  if (key.startsWith('price_') && typeof value === 'number') return formatSoles(value);
  if (key === 'yape_phone') return formatYapePhone(String(value));
  if (key === 'yape_qr_url') return 'Adjunta';
  if (key === 'collector_business_id') return collectorName(String(value));
  return String(value);
}
