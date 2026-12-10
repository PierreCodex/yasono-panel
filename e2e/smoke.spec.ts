// Prueba de humo: entrar con Google (simulado), cuenta sin acceso, resumen, activar una solicitud que coincide,
// activar sin coincidencia con nota obligatoria y un error de red con «Reintentar».
import { type Page, type Route, expect, test } from '@playwright/test';

const SUPABASE = 'http://127.0.0.1:59999';
const NOW = Date.now();
const iso = (minutesAgo: number) => new Date(NOW - minutesAgo * 60_000).toISOString();

type Rpc = (body: Record<string, unknown>) => { status?: number; json: unknown } | 'abort';

/** Google Identity Services falso: su botón entrega un ID token de mentira al panel. */
async function fakeGoogle(page: Page) {
  await page.route('https://accounts.google.com/**', (route) => route.abort());
  await page.addInitScript(() => {
    let callback: ((r: { credential: string }) => void) | null = null;
    (window as unknown as { google: unknown }).google = {
      accounts: {
        id: {
          initialize: (config: { callback: (r: { credential: string }) => void }) => {
            callback = config.callback;
          },
          renderButton: (parent: HTMLElement) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = 'Google';
            button.setAttribute('data-testid', 'google-button');
            button.style.width = '100%';
            button.style.height = '44px';
            button.onclick = () => callback?.({ credential: 'fake.id.token' });
            parent.appendChild(button);
          },
          disableAutoSelect: () => undefined,
        },
      },
    };
  });
}

/** Supabase falso: el canje del ID token y las RPC que se le pasen. */
async function fakeSupabase(page: Page, email: string, rpcs: Record<string, Rpc>) {
  const calls: { fn: string; body: Record<string, unknown> }[] = [];
  await page.route(`${SUPABASE}/auth/v1/**`, async (route: Route) => {
    if (route.request().url().includes('grant_type=id_token')) {
      const token = ['e30', btoa(JSON.stringify({ sub: 'u1', exp: Math.floor(NOW / 1000) + 3600 })), 'x'].join('.');
      return route.fulfill({
        json: {
          access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(NOW / 1000) + 3600,
          refresh_token: 'refresh',
          user: { id: 'u1', aud: 'authenticated', role: 'authenticated', email, app_metadata: {}, user_metadata: {}, created_at: iso(10_000) },
        },
      });
    }
    return route.fulfill({ status: 204, body: '' });
  });
  await page.route(`${SUPABASE}/rest/v1/rpc/**`, async (route: Route) => {
    const fn = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>;
    calls.push({ fn, body });
    const handler = rpcs[fn];
    if (!handler) return route.fulfill({ json: [] });
    const result = handler(body);
    if (result === 'abort') return route.abort('internetdisconnected');
    return route.fulfill({ status: result.status ?? 200, json: result.json });
  });
  return calls;
}

const summary = { json: [{ active_count: 4, trial_count: 2, expiring_count: 1, revenue_month_cents: 25400 }] };
const request = (over: Record<string, unknown>) => ({
  id: 'r1', business_id: 'b1', business_name: 'Bodega Lucho', period: '1m', amount_cents: 2000, status: 'pending',
  reject_reason: null, created_at: iso(5), decided_at: null, match: 'match', payment_id: 7, payment_amount_cents: 2000,
  payment_payer_name: 'Lucía Ramírez', payment_received_at: iso(7), ...over,
});

const business = {
  id: 'b1', name: 'Bodega Lucho', owner_email: 'lucia@test.pe', status: 'active', ends_at: iso(-14_400),
  is_active: true, days_left: 10, has_pending_request: false, created_at: iso(50_000),
};
const planSettings = {
  json: [{
    price_1m_cents: 2000, price_3m_cents: 5500, price_1y_cents: 19900, trial_days: 3, yape_phone: '987654321',
    yape_holder: 'YaSonó', yape_qr_url: null, collector_business_id: 'c0000000-0000-4000-8000-000000000001', updated_at: iso(100),
  }],
};
const yape = { id: 9, amount_cents: 2000, payer_name: 'Mario Gómez', received_at: iso(3), assigned_request_id: null };

async function signIn(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Entrar al panel' })).toBeVisible();
  await expect(page.getByTestId('google-button')).toBeVisible();
  await page.getByTestId('google-button').click();
}

test.beforeEach(async ({ page }) => {
  await fakeGoogle(page);
});

test('una cuenta que no es admin no entra', async ({ page }) => {
  await fakeSupabase(page, 'otra@test.pe', {
    admin_summary: () => ({ status: 403, json: { code: '42501', message: 'Solo administradores', details: null, hint: null } }),
  });
  await signIn(page);
  await expect(page.getByRole('heading', { name: 'Esta cuenta no tiene acceso al panel' })).toBeVisible();
  await page.getByRole('button', { name: 'Salir' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Salir' }).click();
  await expect(page.getByRole('heading', { name: 'Entrar al panel' })).toBeVisible();
});

test('el admin activa una solicitud que coincide y sale de la cola', async ({ page }) => {
  let pending = [request({})];
  const calls = await fakeSupabase(page, 'admin@test.pe', {
    admin_summary: () => summary,
    admin_list_activation_requests: () => ({ json: pending }),
    admin_activate_request: () => {
      pending = [];
      return { json: [{ business_id: 'b1', status: 'active', ends_at: iso(-43_200) }] };
    },
  });
  await signIn(page);
  await expect(page.getByRole('heading', { name: 'Resumen' })).toBeVisible();
  await expect(page.getByText('S/ 254.00')).toBeVisible();
  await expect(page.getByText('1 solicitud por revisar')).toBeVisible();

  await page.getByRole('link', { name: /Ver solicitudes/ }).click();
  const card = page.getByRole('article', { name: 'Solicitud de Bodega Lucho' });
  await expect(card.getByText('✓ Coincide')).toBeVisible();
  await expect(card.getByText('Lucía R.')).toBeVisible();
  await card.getByRole('button', { name: 'Activar' }).click();

  const dialog = page.getByRole('dialog', { name: '¿Activar este plan?' });
  await dialog.getByLabel('Nota (opcional)').fill('Yape confirmado');
  await dialog.getByRole('button', { name: 'Activar plan' }).click();

  await expect(page.getByText('Plan activado · Bodega Lucho')).toBeVisible();
  await expect(page.getByText('Sin solicitudes pendientes')).toBeVisible();
  expect(calls.find((c) => c.fn === 'admin_activate_request')?.body).toEqual({
    p_request_id: 'r1', p_payment_id: null, p_note: 'Yape confirmado', p_force: false,
  });
});

test('sin coincidencia pide nota y activa con p_force', async ({ page }) => {
  const calls = await fakeSupabase(page, 'admin@test.pe', {
    admin_summary: () => summary,
    admin_list_activation_requests: () => ({ json: [request({ match: 'mismatch' })] }),
    admin_activate_request: () => ({ json: [{ business_id: 'b1', status: 'active', ends_at: iso(-43_200) }] }),
  });
  await signIn(page);
  await page.getByRole('navigation').getByRole('link', { name: /Solicitudes/ }).click();
  await expect(page.getByText('No coincide')).toBeVisible();
  await page.getByRole('button', { name: 'Activar', exact: true }).click();

  const dialog = page.getByRole('dialog', { name: 'Activar sin coincidencia' });
  await dialog.getByRole('button', { name: 'Activar sin coincidencia' }).click();
  expect(calls.some((c) => c.fn === 'admin_activate_request')).toBe(false);

  await dialog.getByLabel('Nota obligatoria').fill('Pagó en efectivo');
  await dialog.getByRole('button', { name: 'Activar sin coincidencia' }).click();
  await expect(page.getByText('Plan activado sin coincidencia · Bodega Lucho')).toBeVisible();
  expect(calls.filter((c) => c.fn === 'admin_activate_request')).toHaveLength(1);
  expect(calls.find((c) => c.fn === 'admin_activate_request')?.body).toMatchObject({ p_force: true, p_note: 'Pagó en efectivo' });
});

test('sin internet: error con «Reintentar»', async ({ page }) => {
  let offline = true;
  await fakeSupabase(page, 'admin@test.pe', {
    admin_summary: () => summary,
    admin_list_businesses: () => (offline ? 'abort' : {
      json: [{ id: 'b1', name: 'Bodega Lucho', owner_email: 'lucia@test.pe', status: 'active', ends_at: iso(-14_400),
        is_active: true, days_left: 10, has_pending_request: false, created_at: iso(50_000) }],
    }),
  });
  await signIn(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Negocios' }).click();
  await expect(page.getByText('No pudimos cargar los Negocios')).toBeVisible({ timeout: 15_000 });
  offline = false;
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.getByRole('link', { name: /Bodega Lucho/ })).toBeVisible();
  await expect(page.getByText('lucia@test.pe')).toBeVisible();
});

async function openDetail(page: Page) {
  await page.getByRole('navigation').getByRole('link', { name: 'Negocios' }).click();
  await page.getByRole('link', { name: /Bodega Lucho/ }).click();
  await page.getByRole('button', { name: 'Activar con un Yape' }).click();
  return page.getByRole('dialog');
}

test('detalle: Yape que no coincide con el período → Continuar → nota → p_force', async ({ page }) => {
  const calls = await fakeSupabase(page, 'admin@test.pe', {
    admin_summary: () => summary,
    admin_list_businesses: () => ({ json: [business] }),
    admin_plan_settings: () => planSettings,
    admin_list_collector_payments: () => ({ json: [yape] }),
    admin_activate_business: () => ({ json: [{ business_id: 'b1', status: 'active', ends_at: iso(-500_000) }] }),
  });
  await signIn(page);
  const dialog = await openDetail(page);
  await dialog.getByRole('radio').first().check();
  await dialog.getByLabel('Período').selectOption('1y');
  await expect(dialog.getByText('No coincide')).toBeVisible();
  await dialog.getByRole('button', { name: 'Continuar' }).click();

  await expect(dialog.getByRole('heading', { name: 'Activar sin coincidencia' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Volver' }).click();
  await expect(dialog.getByRole('heading', { name: 'Activar con un Yape' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Continuar' }).click();

  await dialog.getByLabel('Nota obligatoria').fill('Pagó la diferencia en efectivo');
  await dialog.getByRole('button', { name: 'Activar sin coincidencia' }).click();
  await expect(page.getByText('Plan activado sin coincidencia · Bodega Lucho')).toBeVisible();
  expect(calls.find((c) => c.fn === 'admin_activate_business')?.body).toEqual({
    p_business_id: 'b1', p_period: '1y', p_payment_id: 9, p_force: true, p_note: 'Pagó la diferencia en efectivo',
  });
});

test('detalle: el servidor responde «Negocio suspendido»', async ({ page }) => {
  await fakeSupabase(page, 'admin@test.pe', {
    admin_summary: () => summary,
    admin_list_businesses: () => ({ json: [business] }),
    admin_plan_settings: () => planSettings,
    admin_list_collector_payments: () => ({ json: [yape] }),
    admin_activate_business: () => ({ status: 400, json: { code: '22023', message: 'Negocio suspendido: reactívalo primero' } }),
  });
  await signIn(page);
  const dialog = await openDetail(page);
  await dialog.getByRole('radio').first().check();
  await expect(dialog.getByText('✓ Coincide')).toBeVisible();
  await dialog.getByRole('button', { name: 'Activar plan' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Negocio suspendido: reactívalo primero');
});

test('Elegir otro Yape y activar con ese Yape', async ({ page }) => {
  const calls = await fakeSupabase(page, 'admin@test.pe', {
    admin_summary: () => summary,
    admin_list_activation_requests: () => ({ json: [request({ match: 'mismatch' })] }),
    admin_list_collector_payments: () => ({ json: [yape] }),
    admin_activate_request: () => ({ json: [{ business_id: 'b1', status: 'active', ends_at: iso(-43_200) }] }),
  });
  await signIn(page);
  await page.getByRole('navigation').getByRole('link', { name: /Solicitudes/ }).click();
  await page.getByRole('button', { name: 'Elegir otro Yape' }).click();
  const choose = page.getByRole('dialog', { name: 'Elegir otro Yape' });
  await choose.getByRole('radio').first().check();
  await choose.getByRole('button', { name: 'Revisar coincidencia' }).click();

  const card = page.getByRole('article', { name: 'Solicitud de Bodega Lucho' });
  await expect(card.getByText('Mario G.')).toBeVisible();
  await expect(card.getByText('✓ Coincide')).toBeVisible();
  await card.getByRole('button', { name: 'Activar' }).click();
  await page.getByRole('dialog', { name: '¿Activar este plan?' }).getByRole('button', { name: 'Activar plan' }).click();
  await expect(page.getByText('Plan activado · Bodega Lucho')).toBeVisible();
  expect(calls.find((c) => c.fn === 'admin_activate_request')?.body).toMatchObject({ p_payment_id: 9, p_force: false });
});

test('Rechazar sin motivo no se envía', async ({ page }) => {
  const calls = await fakeSupabase(page, 'admin@test.pe', {
    admin_summary: () => summary,
    admin_list_activation_requests: () => ({ json: [request({})] }),
  });
  await signIn(page);
  await page.getByRole('navigation').getByRole('link', { name: /Solicitudes/ }).click();
  await page.getByRole('button', { name: 'Rechazar' }).click();
  const dialog = page.getByRole('dialog', { name: 'Rechazar' });
  await dialog.getByLabel('Motivo del rechazo').fill('');
  await dialog.getByRole('button', { name: 'Rechazar' }).click();
  await expect(dialog).toBeVisible();
  expect(calls.some((c) => c.fn === 'admin_reject_request')).toBe(false);
});

test('Configuración: número de Yape rechazado por el servidor (23514) queda en el campo', async ({ page }) => {
  await fakeSupabase(page, 'admin@test.pe', {
    admin_summary: () => summary,
    admin_list_businesses: () => ({ json: [business] }),
    admin_plan_settings: () => planSettings,
    admin_update_plan_settings: () => ({
      status: 400,
      json: { code: '23514', message: 'new row for relation "plan_settings" violates check constraint "plan_settings_yape_phone_check"' },
    }),
  });
  await signIn(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Configuración' }).click();
  await page.getByLabel('Número de Yape').fill('912 345 678');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar cambios' }).click();
  await expect(page.getByText('El número de Yape tiene 9 dígitos y empieza en 9.')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByLabel('Número de Yape')).toHaveValue('912 345 678');
});
