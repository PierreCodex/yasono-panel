// Solo valores públicos (Story 7.3b): la URL de Supabase, la publishable key y el ID del cliente Web de Google.
// Nunca la secret key, la contraseña de la base ni el secreto del cliente de Google.
const values = {
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL as string | undefined,
  VITE_SUPABASE_PUBLISHABLE_KEY: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined,
  VITE_GOOGLE_WEB_CLIENT_ID: import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID as string | undefined,
};

export const env = {
  supabaseUrl: values.VITE_SUPABASE_URL,
  supabaseKey: values.VITE_SUPABASE_PUBLISHABLE_KEY,
  googleClientId: values.VITE_GOOGLE_WEB_CLIENT_ID,
};

/** Nombres de las variables que faltan, tal como van en `.env`. */
export const missingEnv = (Object.keys(values) as (keyof typeof values)[]).filter((name) => !values[name]);
