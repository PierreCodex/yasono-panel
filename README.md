# yasono-panel

Panel web de administración de YaSonó (Story 7.3b). El administrador entra con Google, atiende las solicitudes de activación del plan y gestiona los Negocios, los Yapes recibidos por el Negocio cobrador, la configuración del plan y el registro de acciones.

Es una aplicación estática (Vite + React 19 + TypeScript, React Router, TanStack Query y `@supabase/supabase-js`). No tiene servidor propio: usa solo las RPC `admin_*` de Supabase con la sesión de Google del administrador. **Los permisos y las reglas los aplica el servidor**: cada RPC comprueba la tabla `admins` y responde `42501` si la cuenta no es admin. La migración y las RPC viven en el repo de YaSonó (`supabase/migrations/20261214000000_activacion.sql` y `20261215000000_panel.sql`).

## Variables de entorno

Copia `.env.example` a `.env` (ignorado por git) y completa:

| Variable | Qué es |
|---|---|
| `VITE_SUPABASE_URL` | URL del proyecto de Supabase (`https://<ref>.supabase.co`). |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key (`sb_publishable_…`). |
| `VITE_GOOGLE_WEB_CLIENT_ID` | ID del cliente **Web** de Google, el mismo que usa la app y que está en Supabase → Auth → Google. |

Son valores públicos: terminan dentro del JavaScript publicado. **Nunca** pongas aquí la secret key (service role) de Supabase, la contraseña de la base de datos ni el secreto del cliente de Google.

## Google

El login usa Google Identity Services en el navegador: Google entrega un ID token a nombre del cliente Web y el panel lo canjea con `supabase.auth.signInWithIdToken` (con un nonce por intento). No hace falta el secreto del cliente.

En Google Cloud → APIs y servicios → Credenciales → el cliente Web, agrega en **Orígenes autorizados de JavaScript**:

- `http://localhost:5173` (desarrollo con `pnpm dev`)
- el dominio del panel en Vercel (p. ej. `https://<proyecto>.vercel.app`) y el dominio propio, si se usa.

No hace falta ninguna URI de redirección (el flujo es por popup).

## Alta de administradores

Por SQL, como explica `supabase/README.md` de YaSonó («Alta del primer admin»). El admin entra antes una vez (en la app o en el panel) para que su cuenta exista en `auth.users`. Una cuenta que no está en `admins` ve «Esta cuenta no tiene acceso al panel».

## Comandos

```sh
pnpm install
pnpm dev                    # http://localhost:5173
pnpm test                   # Vitest: formatos y api.ts
pnpm build                  # tsc + vite build → dist/ + check:bundle
pnpm check:bundle           # falla si dist/ lleva service_role, un JWT service_role, sb_secret_… o GOCSPX-…
pnpm exec playwright test   # prueba de humo (compila con valores falsos y simula Supabase y Google)
```

La primera vez, Playwright necesita su navegador: `pnpm exec playwright install chromium`.

## Despliegue (Vercel)

Solo con autorización del Dueño:

1. En Vercel, «Add New Project» desde el repo `PierreCodex/yasono-panel` (framework Vite; `vercel.json` ya fija la instalación, el build y la salida `dist`).
2. En Settings → Environment Variables, las tres variables de arriba (Production y Preview).
3. Agregar el dominio de Vercel a los orígenes autorizados del cliente Web de Google.
4. Desplegar y entrar con la cuenta admin y con otra cuenta (debe ver «Esta cuenta no tiene acceso al panel»).

`vercel.json` reescribe todas las rutas a `index.html` (SPA) y agrega cabeceras de seguridad: una CSP que solo permite el propio sitio, Supabase (`https://*.supabase.co` y `wss://*.supabase.co`) y `accounts.google.com/gsi`; `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `nosniff`, HSTS y `noindex`.

La imagen del QR de cobro se configura como una dirección `https://`; por la CSP, la vista previa solo se ve si la imagen está en el propio sitio o en Supabase (Storage).

## Origen de los formatos

`src/lib/format.ts` copia de `packages/core` (repo YaSonó) `formatSoles`, `parseSolesToCents`, `formatYapePhone`, `normalizeYapePhone` y `limaDate`, con sus casos de prueba. Si cambian allá, se copian de nuevo.
