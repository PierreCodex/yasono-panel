import { describe, expect, it, vi } from 'vitest';

import {
  type AdminAction,
  type PlanSettings,
  type SettingsForm,
  actionLabel,
  businessActivation,
  matchesPlanFilter,
  historyRow,
  makeApi,
  parseActivationRequests,
  parseAdminActions,
  parseBusinesses,
  parseCollectorPayments,
  parsePlanSettings,
  parseSummary,
  planLabel,
  priceFor,
  requestActivation,
  settingsChanges,
  shouldRetry,
  toPanelError,
} from './api.ts';

const settings: PlanSettings = {
  price1mCents: 2000,
  price3mCents: 5500,
  price1yCents: 19900,
  trialDays: 3,
  yapePhone: '987654321',
  yapeHolder: 'YaSonó',
  yapeQrUrl: null,
  collectorBusinessId: '10000000-0000-0000-0000-000000007330',
  updatedAt: '2026-12-10T15:00:00Z',
};

const form = (over: Partial<SettingsForm> = {}): SettingsForm => ({
  price1m: '20.00',
  price3m: '55.00',
  price1y: '199.00',
  trialDays: '3',
  yapePhone: '987 654 321',
  yapeHolder: 'YaSonó',
  yapeQrUrl: '',
  collectorBusinessId: '10000000-0000-0000-0000-000000007330',
  ...over,
});

describe('lectura de filas', () => {
  it('resumen', () => {
    expect(parseSummary([{ active_count: 4, trial_count: 2, expiring_count: 1, revenue_month_cents: 25400 }])).toEqual({
      activeCount: 4, trialCount: 2, expiringCount: 1, revenueMonthCents: 25400,
    });
    expect(parseSummary([])).toBeNull();
  });

  it('solicitudes con su Yape candidato, sin códigos', () => {
    const [request, empty] = parseActivationRequests([
      {
        id: 'r1', business_id: 'b1', business_name: 'Bodega Lucho', period: '1m', amount_cents: 2000, status: 'pending',
        reject_reason: null, created_at: '2026-12-10T15:44:00Z', decided_at: null, match: 'match', payment_id: 7,
        payment_amount_cents: 2000, payment_payer_name: 'Lucía Ramírez', payment_received_at: '2026-12-10T15:42:00Z',
      },
      {
        id: 'r2', business_id: 'b2', business_name: 'Bodega Pinos', period: '3m', amount_cents: 5500, status: 'pending',
        created_at: '2026-12-10T15:14:00Z', match: 'no_payment', payment_id: null,
      },
      { id: 'r3', business_id: 'b3', period: '2m', amount_cents: 1, status: 'pending', created_at: 'x' },
    ]);
    expect(request?.candidate).toEqual({ id: 7, amountCents: 2000, payerName: 'Lucía Ramírez', receivedAt: '2026-12-10T15:42:00Z' });
    expect(request?.match).toBe('match');
    expect(empty?.candidate).toBeNull();
    expect(parseActivationRequests([{ id: 'r3', period: '2m' }])).toEqual([]);
    expect(Object.keys(request ?? {})).not.toContain('code');
  });

  it('Negocios con correo del Dueño', () => {
    const [b] = parseBusinesses([{
      id: 'b1', name: 'Bodega Lucho', owner_email: 'lucia@test.pe', created_at: '2026-12-01T00:00:00Z', status: 'trial',
      ends_at: '2026-12-13T05:00:00Z', is_active: true, days_left: 3, has_pending_request: true,
    }]);
    expect(b).toMatchObject({ ownerEmail: 'lucia@test.pe', status: 'trial', daysLeft: 3, hasPendingRequest: true });
    expect(parseBusinesses([{ id: 'b2', name: 'Sin plan', status: null }])[0]).toMatchObject({ status: null, isActive: false });
  });

  it('Yapes del cobrador', () => {
    expect(parseCollectorPayments([
      { id: 5, amount_cents: 2000, payer_name: 'Ana', received_at: '2026-12-10T15:00:00Z', assigned_business_id: null },
      { id: 'x', amount_cents: 2000 },
    ])).toEqual([{
      id: 5, amountCents: 2000, payerName: 'Ana', receivedAt: '2026-12-10T15:00:00Z',
      assignedRequestId: null, assignedBusinessId: null, assignedBusinessName: null,
    }]);
  });

  it('configuración', () => {
    expect(parsePlanSettings([{
      price_1m_cents: 2000, price_3m_cents: 5500, price_1y_cents: 19900, trial_days: 3, yape_phone: '987654321',
      yape_holder: 'YaSonó', yape_qr_url: null, collector_business_id: settings.collectorBusinessId,
      updated_at: settings.updatedAt,
    }])).toEqual(settings);
    expect(parsePlanSettings([{ price_1m_cents: 'x' }])).toBeNull();
  });

  it('registro', () => {
    const [a] = parseAdminActions([{
      id: 1, admin_email: 'admin@test.pe', action: 'gift_days', business_id: 'b1', business_name: 'Bodega',
      request_id: null, payment_id: null, details: { days: 7 }, note: 'Cortesía', created_at: '2026-12-10T15:00:00Z',
    }]);
    expect(a).toMatchObject({ adminEmail: 'admin@test.pe', details: { days: 7 }, note: 'Cortesía' });
  });
});

describe('estado del plan', () => {
  it.each([
    [{ status: 'suspended', isActive: false, daysLeft: 0 }, 'Suspendido'],
    [{ status: 'active', isActive: false, daysLeft: 0 }, 'Vencido'],
    [{ status: null, isActive: false, daysLeft: 0 }, 'Vencido'],
    [{ status: 'trial', isActive: true, daysLeft: 2 }, 'En prueba'],
    [{ status: 'active', isActive: true, daysLeft: 3 }, 'Por vencer'],
    [{ status: 'active', isActive: true, daysLeft: 0 }, 'Por vencer'],
    [{ status: 'active', isActive: true, daysLeft: 4 }, 'Activo'],
  ] as const)('%o → %s', (b, label) => {
    expect(planLabel(b)).toBe(label);
  });

  it('precio por período', () => {
    expect(priceFor(settings, '1m')).toBe(2000);
    expect(priceFor(settings, '3m')).toBe(5500);
    expect(priceFor(settings, '1y')).toBe(19900);
  });
});

describe('activar una solicitud de la cola', () => {
  const candidate = { id: 7, amountCents: 2000, payerName: 'Lucía', receivedAt: '2026-12-10T15:42:00Z' };
  const chosen = (amountCents: number) => ({
    id: 9, amountCents, payerName: 'Mario', receivedAt: '2026-12-10T15:30:00Z',
    assignedRequestId: null, assignedBusinessId: null, assignedBusinessName: null,
  });

  it('coincide: el servidor asocia su Yape', () => {
    expect(requestActivation({ amountCents: 2000, match: 'match', candidate }, null))
      .toEqual({ paymentId: null, forced: false, shown: candidate });
  });

  it('no coincide o sin Yape: se fuerza sin Yape', () => {
    expect(requestActivation({ amountCents: 2000, match: 'mismatch', candidate }, null))
      .toEqual({ paymentId: null, forced: true, shown: null });
    expect(requestActivation({ amountCents: 2000, match: 'no_payment', candidate: null }, null).forced).toBe(true);
  });

  it('otro Yape elegido: se asocia, forzado solo si el monto es otro', () => {
    expect(requestActivation({ amountCents: 2000, match: 'mismatch', candidate }, chosen(2000)))
      .toMatchObject({ paymentId: 9, forced: false });
    expect(requestActivation({ amountCents: 2000, match: 'match', candidate }, chosen(5500)))
      .toMatchObject({ paymentId: 9, forced: true });
  });
});

describe('registro e historial', () => {
  const action = (over: Partial<AdminAction>): AdminAction => ({
    id: 1, adminEmail: 'a@test.pe', action: 'activate_business', businessId: 'b1', businessName: 'Bodega',
    requestId: null, paymentId: 7, details: { period: '1y', amount_cents: 2000, forced: true }, note: null,
    createdAt: '2026-12-10T15:00:00Z', ...over,
  });

  it('textos de las acciones', () => {
    expect(actionLabel(action({}))).toBe('Activó el plan sin coincidencia');
    expect(actionLabel(action({ action: 'activate_request', details: {} }))).toBe('Activó la solicitud');
    expect(actionLabel(action({ action: 'update_settings' }))).toBe('Actualizó la configuración');
    expect(actionLabel(action({ action: 'otra_cosa' }))).toBe('otra_cosa');
  });

  it('historial: período, días y monto solo si hubo Yape', () => {
    expect(historyRow(action({}))).toMatchObject({ action: 'Activación sin coincidencia', period: '1 año', amountCents: 2000 });
    expect(historyRow(action({ action: 'activate_request', paymentId: null, details: { period: '1m', amount_cents: 1000 } })))
      .toMatchObject({ action: 'Activación', period: '1 mes', amountCents: null });
    expect(historyRow(action({ action: 'gift_days', paymentId: null, details: { days: 1 } })))
      .toMatchObject({ action: 'Días de cortesía', period: '1 día', amountCents: null });
    expect(historyRow(action({ action: 'suspend', paymentId: null, details: {} }))).toMatchObject({ period: '—' });
  });
});

describe('configuración', () => {
  it('sin cambios no envía nada', () => {
    expect(settingsChanges(form(), settings)).toEqual({ errors: {}, changes: {} });
  });

  it('solo las claves que cambian, en céntimos y con el número normalizado', () => {
    expect(settingsChanges(form({ price1m: '25', yapePhone: '+51 912 345 678', yapeQrUrl: 'https://x.supabase.co/qr.png' }), settings))
      .toEqual({ errors: {}, changes: { price_1m_cents: 2500, yape_phone: '912345678', yape_qr_url: 'https://x.supabase.co/qr.png' } });
  });

  it('vacío borra titular, QR y cobrador', () => {
    expect(settingsChanges(form({ yapeHolder: ' ', collectorBusinessId: '' }), settings).changes)
      .toEqual({ yape_holder: null, collector_business_id: null });
  });

  it('errores por campo y ningún cambio', () => {
    const { errors, changes } = settingsChanges(
      form({ price3m: '0', trialDays: '400', yapePhone: '887654321', yapeQrUrl: 'http://x', yapeHolder: 'x'.repeat(61) }),
      settings,
    );
    expect(Object.keys(errors).sort()).toEqual(['price3m', 'trialDays', 'yapeHolder', 'yapePhone', 'yapeQrUrl']);
    expect(changes).toEqual({});
  });
});

describe('errores', () => {
  it('42501: sin acceso', () => {
    expect(toPanelError({ code: '42501', message: 'Solo administradores' })).toMatchObject({ kind: 'denied' });
  });

  it.each(['22023', '55000', '23505', '53400'])('%s: el mensaje del servidor', (code) => {
    expect(toPanelError({ code, message: 'Negocio suspendido: reactívalo primero' }))
      .toEqual({ kind: 'rule', code, message: 'Negocio suspendido: reactívalo primero' });
  });

  it('23514 del número de Yape: error en el campo', () => {
    expect(toPanelError({
      code: '23514',
      message: 'new row for relation "plan_settings" violates check constraint "plan_settings_yape_phone_check"',
    })).toMatchObject({ kind: 'field', field: 'yapePhone' });
  });

  it('sin internet', () => {
    expect(toPanelError({ message: 'TypeError: Failed to fetch', code: '' })).toMatchObject({ kind: 'network' });
    expect(toPanelError(new TypeError('NetworkError when attempting to fetch resource.'))).toMatchObject({ kind: 'network' });
  });

  it('sesión vencida y desconocido', () => {
    expect(toPanelError({ code: 'PGRST301', message: 'JWT expired' })).toMatchObject({ kind: 'auth' });
    expect(toPanelError({ code: 'XX000', message: 'boom' })).toMatchObject({ kind: 'unknown' });
  });

  it('solo se reintenta sin red, nunca una regla', () => {
    expect(shouldRetry(0, { message: 'Failed to fetch' })).toBe(true);
    expect(shouldRetry(2, { message: 'Failed to fetch' })).toBe(false);
    expect(shouldRetry(0, { code: '22023', message: 'x' })).toBe(false);
    expect(shouldRetry(0, { code: '42501', message: 'x' })).toBe(false);
  });
});

describe('llamadas', () => {
  it('pasa los argumentos con nombre y propaga el error del servidor', async () => {
    const rpc = vi.fn(async (fn: string) =>
      fn === 'admin_activate_business'
        ? { data: null, error: { code: '22023', message: 'El Yape no coincide con el precio del período' } }
        : { data: [{ active_count: 1, trial_count: 0, expiring_count: 0, revenue_month_cents: 0 }], error: null },
    );
    const api = makeApi({ rpc });
    await expect(api.summary()).resolves.toMatchObject({ activeCount: 1 });
    await expect(api.activateBusiness({ businessId: 'b1', period: '1y', paymentId: 7, force: false, note: '  ' }))
      .rejects.toMatchObject({ code: '22023' });
    expect(rpc).toHaveBeenLastCalledWith('admin_activate_business', {
      p_business_id: 'b1', p_period: '1y', p_payment_id: 7, p_force: false, p_note: null,
    });
  });

  it('el historial filtra por Negocio', async () => {
    const rpc = vi.fn(async () => ({ data: [], error: null }));
    await makeApi({ rpc }).actions('b1');
    expect(rpc).toHaveBeenCalledWith('admin_list_actions', { p_limit: 200, p_business_id: 'b1' });
  });
});

describe('filtro de Negocios como el resumen', () => {
  it('«Por vencer» incluye una prueba con 3 días o menos', () => {
    expect(matchesPlanFilter({ status: 'trial', isActive: true, daysLeft: 2 }, 'Por vencer')).toBe(true);
    expect(matchesPlanFilter({ status: 'active', isActive: true, daysLeft: 3 }, 'Por vencer')).toBe(true);
    expect(matchesPlanFilter({ status: 'active', isActive: true, daysLeft: 4 }, 'Por vencer')).toBe(false);
    expect(matchesPlanFilter({ status: 'active', isActive: false, daysLeft: 0 }, 'Por vencer')).toBe(false);
    expect(matchesPlanFilter({ status: 'suspended', isActive: false, daysLeft: 0 }, 'Por vencer')).toBe(false);
  });

  it('los demás filtros por estado', () => {
    expect(matchesPlanFilter({ status: 'trial', isActive: true, daysLeft: 2 }, 'En prueba')).toBe(true);
    expect(matchesPlanFilter({ status: 'suspended', isActive: false, daysLeft: 0 }, 'Suspendido')).toBe(true);
    expect(matchesPlanFilter({ status: null, isActive: false, daysLeft: 0 }, 'Todos')).toBe(true);
  });
});

describe('activar un Negocio con un Yape', () => {
  it('mismo monto: sin forzar', () => {
    expect(businessActivation(2000, 2000, false)).toEqual({ amountMatches: true, needsForce: false, forced: false });
  });

  it('otro monto: primero pide el paso forzado, después fuerza', () => {
    expect(businessActivation(2000, 19900, false)).toEqual({ amountMatches: false, needsForce: true, forced: false });
    expect(businessActivation(2000, 19900, true)).toEqual({ amountMatches: false, needsForce: true, forced: true });
  });

  it('sin Yape o sin precio no decide nada', () => {
    expect(businessActivation(null, 2000, true)).toEqual({ amountMatches: false, needsForce: false, forced: false });
    expect(businessActivation(2000, null, true)).toEqual({ amountMatches: false, needsForce: false, forced: false });
  });
});
