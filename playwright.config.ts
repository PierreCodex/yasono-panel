// Prueba de humo del panel (Story 7.3b): el panel compilado con valores falsos y Supabase y Google simulados en el
// navegador (nada sale a internet). `pnpm exec playwright test`.
import { defineConfig, devices } from '@playwright/test';

const PORT = 4317;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${PORT}`, locale: 'es-PE', timezoneId: 'America/Lima', trace: 'retain-on-failure' },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'] } },
    { name: 'movil', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `pnpm exec vite build --outDir dist-smoke && pnpm exec vite preview --outDir dist-smoke --port ${PORT} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      VITE_SUPABASE_URL: 'http://127.0.0.1:59999',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_smoke',
      VITE_GOOGLE_WEB_CLIENT_ID: 'smoke.apps.googleusercontent.com',
    },
  },
});
