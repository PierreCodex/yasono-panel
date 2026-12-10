// Acceso a las RPC `admin_*` de YaSonó (Story 7.3b) con la sesión del administrador. Aquí solo se llama, se leen las
// filas y se traducen los errores: las reglas (quién es admin, coincidencias, montos, suspensiones) las aplica siempre
// el servidor. Ninguna respuesta trae el código de seguridad del Yape ni el que escribió el Dueño.
import { normalizeYapePhone, parseSolesToCents } from './format.ts';

export type PeriodId = '1m' | '3m' | '1y';
export const PERIODS: readonly PeriodId[] = ['1m', '3m', '1y'];
export const PERIOD_LABELS: Record<PeriodId, string> = { '1m': '1 mes', '3m': '3 meses', '1y': '1 año' };

export type Summary = { activeCount: number; trialCount: number; expiringCount: number; revenueMonthCents: number };

export type MatchKind = 'match' | 'mismatch' | 'no_payment';

export type CandidatePayment = { id: number; amountCents: number; payerName: string | null; receivedAt: string };

export type ActivationRequest = {
  id: string;
  businessId: string;
  businessName: string;
  period: PeriodId;
  amountCents: number;
  status: 'pending' | 'activated' | 'rejected';
  rejectReason: string | null;
  createdAt: string;
  decidedAt: string | null;
  match: MatchKind | null;
  candidate: CandidatePayment | null;
};

export type SubscriptionStatus = 'trial' | 'active' | 'suspended';

export type Business = {
  id: string;
  name: string;
  ownerEmail: string | null;
  createdAt: string;
  status: SubscriptionStatus | null;
  endsAt: string | null;
  isActive: boolean;
  daysLeft: number;
  hasPendingRequest: boolean;
};

export type CollectorPayment = {
  id: number;
  amountCents: number;
  payerName: string | null;
  receivedAt: string;
  assignedRequestId: string | null;
  assignedBusinessId: string | null;
  assignedBusinessName: string | null;
};

export type PlanSettings = {
  price1mCents: number;
  price3mCents: number;
  price1yCents: number;
  trialDays: number;
  yapePhone: string | null;
  yapeHolder: string | null;
  yapeQrUrl: string | null;
  collectorBusinessId: string | null;
  updatedAt: string | null;
};

export type AdminActionKind =
  | 'activate_request'
  | 'activate_business'
  | 'reject_request'
  | 'extend_plan'
  | 'gift_days'
  | 'suspend'
  | 'reactivate'
  | 'update_settings';

export type AdminAction = {
  id: number;
  adminEmail: string | null;
  action: AdminActionKind | string;
  businessId: string | null;
  businessName: string | null;
  requestId: string | null;
  paymentId: number | null;
  details: Record<string, unknown>;
  note: string | null;
  createdAt: string;
};

// ── Lectura de filas ──

type Row = Record<string, unknown>;

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const int = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isSafeInteger(n) ? n : null;
};
const bool = (v: unknown): boolean => v === true;
const isPeriod = (v: unknown): v is PeriodId => v === '1m' || v === '3m' || v === '1y';

function rowsOf(data: unknown): Row[] {
  if (Array.isArray(data)) return data.filter((r): r is Row => !!r && typeof r === 'object');
  return data && typeof data === 'object' ? [data as Row] : [];
}

export function parseSummary(data: unknown): Summary | null {
  const row = rowsOf(data)[0];
  if (!row) return null;
  return {
    activeCount: int(row.active_count) ?? 0,
    trialCount: int(row.trial_count) ?? 0,
    expiringCount: int(row.expiring_count) ?? 0,
    revenueMonthCents: int(row.revenue_month_cents) ?? 0,
  };
}

export function parseActivationRequests(data: unknown): ActivationRequest[] {
  return rowsOf(data).flatMap((row): ActivationRequest[] => {
    const id = str(row.id);
    const businessId = str(row.business_id);
    const amountCents = int(row.amount_cents);
    const status = row.status;
    const createdAt = str(row.created_at);
    if (!id || !businessId || amountCents == null || !isPeriod(row.period) || !createdAt) return [];
    if (status !== 'pending' && status !== 'activated' && status !== 'rejected') return [];
    const match = row.match === 'match' || row.match === 'mismatch' || row.match === 'no_payment' ? row.match : null;
    const paymentId = int(row.payment_id);
    const paymentAmount = int(row.payment_amount_cents);
    const paymentAt = str(row.payment_received_at);
    return [{
      id,
      businessId,
      businessName: str(row.business_name) ?? '—',
      period: row.period,
      amountCents,
      status,
      rejectReason: str(row.reject_reason),
      createdAt,
      decidedAt: str(row.decided_at),
      match,
      candidate:
        paymentId != null && paymentAmount != null && paymentAt
          ? { id: paymentId, amountCents: paymentAmount, payerName: str(row.payment_payer_name), receivedAt: paymentAt }
          : null,
    }];
  });
}

export function parseBusinesses(data: unknown): Business[] {
  return rowsOf(data).flatMap((row): Business[] => {
    const id = str(row.id);
    const name = str(row.name);
    if (!id || !name) return [];
    const status = row.status === 'trial' || row.status === 'active' || row.status === 'suspended' ? row.status : null;
    return [{
      id,
      name,
      ownerEmail: str(row.owner_email),
      createdAt: str(row.created_at) ?? '',
      status,
      endsAt: str(row.ends_at),
      isActive: bool(row.is_active),
      daysLeft: Math.max(0, int(row.days_left) ?? 0),
      hasPendingRequest: bool(row.has_pending_request),
    }];
  });
}

export function parseCollectorPayments(data: unknown): CollectorPayment[] {
  return rowsOf(data).flatMap((row): CollectorPayment[] => {
    const id = int(row.id);
    const amountCents = int(row.amount_cents);
    const receivedAt = str(row.received_at);
    if (id == null || amountCents == null || !receivedAt) return [];
    return [{
      id,
      amountCents,
      payerName: str(row.payer_name),
      receivedAt,
      assignedRequestId: str(row.assigned_request_id),
      assignedBusinessId: str(row.assigned_business_id),
      assignedBusinessName: str(row.assigned_business_name),
    }];
  });
}

export function parsePlanSettings(data: unknown): PlanSettings | null {
  const row = rowsOf(data)[0];
  if (!row) return null;
  const price1mCents = int(row.price_1m_cents);
  const price3mCents = int(row.price_3m_cents);
  const price1yCents = int(row.price_1y_cents);
  const trialDays = int(row.trial_days);
  if (price1mCents == null || price3mCents == null || price1yCents == null || trialDays == null) return null;
  return {
    price1mCents,
    price3mCents,
    price1yCents,
    trialDays,
    yapePhone: str(row.yape_phone),
    yapeHolder: str(row.yape_holder),
    yapeQrUrl: str(row.yape_qr_url),
    collectorBusinessId: str(row.collector_business_id),
    updatedAt: str(row.updated_at),
  };
}

export function parseAdminActions(data: unknown): AdminAction[] {
  return rowsOf(data).flatMap((row): AdminAction[] => {
    const id = int(row.id);
    const action = str(row.action);
    const createdAt = str(row.created_at);
    if (id == null || !action || !createdAt) return [];
    const details = row.details && typeof row.details === 'object' && !Array.isArray(row.details) ? (row.details as Row) : {};
    return [{
      id,
      adminEmail: str(row.admin_email),
      action,
      businessId: str(row.business_id),
      businessName: str(row.business_name),
      requestId: str(row.request_id),
      paymentId: int(row.payment_id),
      details,
      note: str(row.note),
      createdAt,
    }];
  });
}

// ── Estado del plan, precios y activación ──

export type PlanLabel = 'Activo' | 'En prueba' | 'Por vencer' | 'Vencido' | 'Suspendido';
export const PLAN_LABELS: readonly PlanLabel[] = ['Activo', 'En prueba', 'Por vencer', 'Vencido', 'Suspendido'];
export const PLAN_TONES: Record<PlanLabel, 'green' | 'blue' | 'amber' | 'red' | 'gray'> = {
  Activo: 'green', 'En prueba': 'blue', 'Por vencer': 'amber', Vencido: 'red', Suspendido: 'gray',
};

/** Estado que muestra el panel, con lo que calculó el servidor (`is_active`, `days_left` de Lima). */
export function planLabel(b: Pick<Business, 'status' | 'isActive' | 'daysLeft'>): PlanLabel {
  if (b.status === 'suspended') return 'Suspendido';
  if (!b.isActive) return 'Vencido';
  if (b.status === 'trial') return 'En prueba';
  return b.daysLeft <= 3 ? 'Por vencer' : 'Activo';
}

/**
 * Filtro de Negocios. «Por vencer» cuenta como `admin_summary`: todo plan vigente (activo o en prueba) con 3 días o
 * menos, así el filtro y el número del resumen coinciden. El resto, por su estado.
 */
export function matchesPlanFilter(b: Pick<Business, 'status' | 'isActive' | 'daysLeft'>, filter: PlanLabel | 'Todos'): boolean {
  if (filter === 'Todos') return true;
  if (filter === 'Por vencer') return b.isActive && b.status !== 'suspended' && b.daysLeft <= 3;
  return planLabel(b) === filter;
}

export function priceFor(settings: PlanSettings, period: PeriodId): number {
  return period === '1m' ? settings.price1mCents : period === '3m' ? settings.price3mCents : settings.price1yCents;
}

/**
 * Cómo se activa una solicitud de la cola. Con otro Yape elegido a mano, se asocia ese Yape (forzado si el monto no es
 * el de la solicitud). Sin él, el servidor asocia el Yape que coincide; si no coincide, se fuerza sin Yape.
 */
export function requestActivation(
  request: Pick<ActivationRequest, 'amountCents' | 'match' | 'candidate'>,
  chosen: CollectorPayment | null,
): { paymentId: number | null; forced: boolean; shown: CandidatePayment | null } {
  if (chosen) return { paymentId: chosen.id, forced: chosen.amountCents !== request.amountCents, shown: chosen };
  if (request.match === 'match') return { paymentId: null, forced: false, shown: request.candidate };
  return { paymentId: null, forced: true, shown: null };
}

/**
 * «Activar con un Yape» / «Asignar a un Negocio»: si el monto del Yape no es el precio del período, se pide un paso
 * aparte (`needsForce`) y, ya confirmado, se activa con `p_force` (`forced`).
 */
export function businessActivation(
  yapeAmountCents: number | null,
  priceCents: number | null,
  forceConfirmed: boolean,
): { amountMatches: boolean; needsForce: boolean; forced: boolean } {
  const known = yapeAmountCents != null && priceCents != null;
  const amountMatches = known && yapeAmountCents === priceCents;
  const needsForce = known && !amountMatches;
  return { amountMatches, needsForce, forced: needsForce && forceConfirmed };
}

// ── Registro e historial ──

const forcedOf = (a: AdminAction) => a.details.forced === true;

export function actionLabel(a: AdminAction): string {
  switch (a.action) {
    case 'activate_request':
      return forcedOf(a) ? 'Activó la solicitud sin coincidencia' : 'Activó la solicitud';
    case 'activate_business':
      return forcedOf(a) ? 'Activó el plan sin coincidencia' : 'Activó el plan con un Yape';
    case 'reject_request':
      return 'Rechazó la solicitud';
    case 'extend_plan':
      return 'Extendió el plan';
    case 'gift_days':
      return 'Regaló días';
    case 'suspend':
      return 'Suspendió el plan';
    case 'reactivate':
      return 'Reactivó el plan';
    case 'update_settings':
      return 'Actualizó la configuración';
    default:
      return a.action;
  }
}

export type HistoryRow = { id: number; when: string; action: string; period: string; amountCents: number | null };

/** Historial de un Negocio (de su registro): qué pasó, por cuánto tiempo y con cuánto se pagó (solo con Yape). */
export function historyRow(a: AdminAction): HistoryRow {
  const period = isPeriod(a.details.period) ? PERIOD_LABELS[a.details.period] : null;
  const days = int(a.details.days);
  const amount = int(a.details.amount_cents);
  const label: Record<string, string> = {
    activate_request: forcedOf(a) ? 'Activación sin coincidencia' : 'Activación',
    activate_business: forcedOf(a) ? 'Activación sin coincidencia' : 'Activación',
    reject_request: 'Solicitud rechazada',
    extend_plan: 'Extensión',
    gift_days: 'Días de cortesía',
    suspend: 'Suspensión',
    reactivate: 'Reactivación',
  };
  const paid = (a.action === 'activate_request' || a.action === 'activate_business') && a.paymentId != null;
  return {
    id: a.id,
    when: a.createdAt,
    action: label[a.action] ?? actionLabel(a),
    period: period ?? (days != null ? `${days} ${days === 1 ? 'día' : 'días'}` : '—'),
    amountCents: paid ? amount : null,
  };
}

// ── Configuración ──

export type SettingsField =
  | 'price1m' | 'price3m' | 'price1y' | 'trialDays' | 'yapePhone' | 'yapeHolder' | 'yapeQrUrl' | 'collectorBusinessId';

export type SettingsForm = Record<SettingsField, string>;

export const SETTINGS_COLUMNS: Record<SettingsField, string> = {
  price1m: 'price_1m_cents',
  price3m: 'price_3m_cents',
  price1y: 'price_1y_cents',
  trialDays: 'trial_days',
  yapePhone: 'yape_phone',
  yapeHolder: 'yape_holder',
  yapeQrUrl: 'yape_qr_url',
  collectorBusinessId: 'collector_business_id',
};

export const SETTINGS_ERRORS: Record<SettingsField, string> = {
  price1m: 'Escribe un precio mayor que cero, con hasta 2 decimales.',
  price3m: 'Escribe un precio mayor que cero, con hasta 2 decimales.',
  price1y: 'Escribe un precio mayor que cero, con hasta 2 decimales.',
  trialDays: 'Escribe un número de días entre 0 y 365.',
  yapePhone: 'El número de Yape tiene 9 dígitos y empieza en 9.',
  yapeHolder: 'El titular tiene entre 1 y 60 caracteres.',
  yapeQrUrl: 'La imagen del QR debe ser una dirección https://.',
  collectorBusinessId: 'Elige un Negocio de la lista.',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Valida el formulario y arma solo las claves que cambian (como pide `admin_update_plan_settings`). Un campo vacío de
 * número, titular, QR o cobrador se envía como `null` (lo borra).
 */
export function settingsChanges(
  form: SettingsForm,
  current: PlanSettings,
): { errors: Partial<Record<SettingsField, string>>; changes: Record<string, string | number | null> } {
  const errors: Partial<Record<SettingsField, string>> = {};
  const next: Partial<Record<SettingsField, string | number | null>> = {};

  for (const field of ['price1m', 'price3m', 'price1y'] as const) {
    const cents = parseSolesToCents(form[field]);
    if (cents == null) errors[field] = SETTINGS_ERRORS[field];
    else next[field] = cents;
  }
  const trial = form.trialDays.trim();
  if (!/^\d{1,3}$/.test(trial) || Number(trial) > 365) errors.trialDays = SETTINGS_ERRORS.trialDays;
  else next.trialDays = Number(trial);

  const phone = form.yapePhone.trim();
  if (phone === '') next.yapePhone = null;
  else {
    const digits = normalizeYapePhone(phone);
    if (!digits) errors.yapePhone = SETTINGS_ERRORS.yapePhone;
    else next.yapePhone = digits;
  }
  const holder = form.yapeHolder.trim();
  if (holder.length > 60) errors.yapeHolder = SETTINGS_ERRORS.yapeHolder;
  else next.yapeHolder = holder === '' ? null : holder;

  const qr = form.yapeQrUrl.trim();
  if (qr !== '' && !/^https:\/\/\S+$/i.test(qr)) errors.yapeQrUrl = SETTINGS_ERRORS.yapeQrUrl;
  else next.yapeQrUrl = qr === '' ? null : qr;

  const collector = form.collectorBusinessId.trim();
  if (collector !== '' && !UUID.test(collector)) errors.collectorBusinessId = SETTINGS_ERRORS.collectorBusinessId;
  else next.collectorBusinessId = collector === '' ? null : collector;

  const before: Record<SettingsField, string | number | null> = {
    price1m: current.price1mCents,
    price3m: current.price3mCents,
    price1y: current.price1yCents,
    trialDays: current.trialDays,
    yapePhone: current.yapePhone,
    yapeHolder: current.yapeHolder,
    yapeQrUrl: current.yapeQrUrl,
    collectorBusinessId: current.collectorBusinessId,
  };
  const changes: Record<string, string | number | null> = {};
  if (Object.keys(errors).length === 0) {
    for (const field of Object.keys(next) as SettingsField[]) {
      const value = next[field] ?? null;
      if (value !== before[field]) changes[SETTINGS_COLUMNS[field]] = value;
    }
  }
  return { errors, changes };
}

// ── Errores ──

export type PanelErrorKind = 'denied' | 'auth' | 'network' | 'rule' | 'field' | 'unknown';
export type PanelError = { kind: PanelErrorKind; code: string | null; message: string; field?: SettingsField };

export const ERROR_TEXT = {
  denied: 'Esta cuenta no tiene acceso al panel',
  auth: 'Tu sesión venció. Vuelve a entrar con Google.',
  network: 'Revisa tu conexión e inténtalo de nuevo.',
  unknown: 'Ocurrió un problema. Inténtalo de nuevo.',
} as const;

/** Códigos de Postgres con los que el servidor explica por qué no aplicó una regla: se muestra su mensaje tal cual. */
const RULE_CODES = new Set(['22023', '55000', '23505', '53400', 'P0002', '23503']);
const AUTH_CODES = new Set(['PGRST301', 'PGRST302', 'PGRST303', 'bad_jwt', 'session_not_found', 'refresh_token_not_found']);
// Igual que `classifyRequestError` de packages/core.
const NETWORK_MESSAGE =
  /network request failed|failed to fetch|fetch failed|network error|networkerror|timed? ?out|aborted|load failed/i;

type ErrorLike = { code?: unknown; status?: unknown; message?: unknown; name?: unknown; details?: unknown };

export function toPanelError(error: unknown): PanelError {
  const e = (error && typeof error === 'object' ? error : {}) as ErrorLike;
  const code = typeof e.code === 'string' && e.code !== '' ? e.code : null;
  const message = typeof e.message === 'string' ? e.message : '';
  const text = [e.message, e.name, e.details].filter((v): v is string => typeof v === 'string').join(' ');

  if (code === '42501') return { kind: 'denied', code, message: ERROR_TEXT.denied };
  if ((code && AUTH_CODES.has(code)) || e.status === 401) return { kind: 'auth', code, message: ERROR_TEXT.auth };
  if (code === '23514') {
    const field = (Object.keys(SETTINGS_COLUMNS) as SettingsField[]).find((f) =>
      message.includes(`plan_settings_${SETTINGS_COLUMNS[f]}_check`),
    );
    return field
      ? { kind: 'field', code, field, message: SETTINGS_ERRORS[field] }
      : { kind: 'rule', code, message: message || ERROR_TEXT.unknown };
  }
  if (code && RULE_CODES.has(code) && message) return { kind: 'rule', code, message };
  if (NETWORK_MESSAGE.test(text) || (!code && error instanceof TypeError)) {
    return { kind: 'network', code, message: ERROR_TEXT.network };
  }
  return { kind: 'unknown', code, message: ERROR_TEXT.unknown };
}

/** Reintentar solo lo que puede salir bien solo (sin red); nunca una regla del servidor ni un permiso. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  return failureCount < 2 && toPanelError(error).kind === 'network';
}

// ── Llamadas ──

/** Cuántas filas pide el panel de cada lista (el servidor corta ahí): al llegar al tope, la pantalla lo dice. */
export const LIST_LIMITS = { requests: 200, payments: 500, actions: 300, businessActions: 200 } as const;
/** Yapes recibidos: el servidor devuelve los de los últimos 30 días. */
export const PAYMENTS_DAYS = 30;

export type RpcClient = {
  rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;
};

const optionalNote = (note: string | undefined | null) => {
  const trimmed = (note ?? '').trim();
  return trimmed === '' ? null : trimmed;
};

export function makeApi(client: RpcClient) {
  async function call(fn: string, args?: Record<string, unknown>): Promise<unknown> {
    const { data, error } = await client.rpc(fn, args);
    if (error) throw error;
    return data;
  }

  return {
    summary: async () => parseSummary(await call('admin_summary')),
    pendingRequests: async () =>
      parseActivationRequests(await call('admin_list_activation_requests', { p_status: 'pending', p_limit: LIST_LIMITS.requests })),
    businesses: async () => parseBusinesses(await call('admin_list_businesses')),
    collectorPayments: async () => parseCollectorPayments(await call('admin_list_collector_payments', { p_limit: LIST_LIMITS.payments })),
    planSettings: async () => parsePlanSettings(await call('admin_plan_settings')),
    actions: async (businessId?: string) =>
      parseAdminActions(
        await call('admin_list_actions', businessId ? { p_limit: LIST_LIMITS.businessActions, p_business_id: businessId } : { p_limit: LIST_LIMITS.actions }),
      ),

    activateRequest: (a: { requestId: string; paymentId: number | null; note?: string; force: boolean }) =>
      call('admin_activate_request', {
        p_request_id: a.requestId,
        p_payment_id: a.paymentId,
        p_note: optionalNote(a.note),
        p_force: a.force,
      }),
    rejectRequest: (a: { requestId: string; reason: string; note?: string }) =>
      call('admin_reject_request', { p_request_id: a.requestId, p_reason: a.reason.trim(), p_note: optionalNote(a.note) }),
    activateBusiness: (a: { businessId: string; period: PeriodId; paymentId: number; force: boolean; note?: string }) =>
      call('admin_activate_business', {
        p_business_id: a.businessId,
        p_period: a.period,
        p_payment_id: a.paymentId,
        p_force: a.force,
        p_note: optionalNote(a.note),
      }),
    extendPlan: (a: { businessId: string; period: PeriodId; note?: string }) =>
      call('admin_extend_plan', { p_business_id: a.businessId, p_period: a.period, p_note: optionalNote(a.note) }),
    giftDays: (a: { businessId: string; days: number; note?: string }) =>
      call('admin_gift_days', { p_business_id: a.businessId, p_days: a.days, p_note: optionalNote(a.note) }),
    suspend: (a: { businessId: string; note?: string }) =>
      call('admin_suspend', { p_business_id: a.businessId, p_note: optionalNote(a.note) }),
    reactivate: (a: { businessId: string; note?: string }) =>
      call('admin_reactivate', { p_business_id: a.businessId, p_note: optionalNote(a.note) }),
    updateSettings: async (changes: Record<string, unknown>) =>
      parsePlanSettings(await call('admin_update_plan_settings', { p_changes: changes })),
  };
}

export type Api = ReturnType<typeof makeApi>;
