// Entrar con Google en el navegador (Story 7.3b), como la app (AD-4): Google Identity Services entrega un ID token a
// nombre del cliente Web y Supabase lo canjea con `signInWithIdToken`. Sin secreto del cliente de Google.
// Un nonce aleatorio por intento: Google firma su SHA-256 dentro del token y Supabase lo compara con el original.

const GSI_SRC = 'https://accounts.google.com/gsi/client';

type CredentialResponse = { credential?: string };

type GoogleId = {
  initialize: (config: {
    client_id: string;
    callback: (response: CredentialResponse) => void;
    nonce?: string;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    ux_mode?: 'popup' | 'redirect';
    use_fedcm_for_button?: boolean;
    itp_support?: boolean;
  }) => void;
  renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
  disableAutoSelect: () => void;
};

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
  }
}

let loading: Promise<GoogleId> | null = null;

/** Carga el script de Google una sola vez. Falla si no carga (sin internet o bloqueado). */
export function loadGoogle(): Promise<GoogleId> {
  const ready = window.google?.accounts?.id;
  if (ready) return Promise.resolve(ready);
  if (loading) return loading;
  loading = new Promise<GoogleId>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GSI_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      const id = window.google?.accounts?.id;
      if (id) resolve(id);
      else reject(new Error('google_no_disponible'));
    };
    script.onerror = () => reject(new Error('google_no_cargo'));
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    loading = null;
    document.querySelector(`script[src="${GSI_SRC}"]`)?.remove();
    throw error;
  });
  return loading;
}

function toHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Nonce aleatorio (`raw`, para Supabase) y su SHA-256 en hex (`hashed`, para Google). */
export async function makeNonce(): Promise<{ raw: string; hashed: string }> {
  const raw = toHex(crypto.getRandomValues(new Uint8Array(32)).buffer);
  const hashed = toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)));
  return { raw, hashed };
}

/**
 * Dibuja el botón oficial de Google dentro de `parent` y llama a `onToken` con el ID token y el nonce original cuando
 * el admin elige su cuenta. `isCurrent` dice si el intento sigue vigente. Devuelve una función que lo invalida.
 */
export async function renderGoogleButton(
  parent: HTMLElement,
  clientId: string,
  isCurrent: () => boolean,
  onToken: (idToken: string, rawNonce: string) => void,
): Promise<() => void> {
  const [google, nonce] = await Promise.all([loadGoogle(), makeNonce()]);
  // Si ya hay un intento más nuevo, este no toca la configuración de Google.
  if (!isCurrent()) return () => undefined;
  let active = true;
  google.initialize({
    client_id: clientId,
    nonce: nonce.hashed,
    auto_select: false,
    ux_mode: 'popup',
    use_fedcm_for_button: true,
    itp_support: true,
    callback: (response) => {
      if (active && isCurrent() && response.credential) onToken(response.credential, nonce.raw);
    },
  });
  parent.replaceChildren();
  google.renderButton(parent, {
    type: 'standard',
    theme: 'outline',
    size: 'large',
    text: 'signin_with',
    shape: 'rectangular',
    logo_alignment: 'left',
    locale: 'es-419',
    width: Math.max(200, Math.min(400, Math.floor(parent.getBoundingClientRect().width) || 320)),
  });
  return () => {
    active = false;
  };
}

/** Al salir: que Google no vuelva a entrar solo con la misma cuenta. */
export function forgetGoogleAccount(): void {
  window.google?.accounts?.id?.disableAutoSelect();
}
