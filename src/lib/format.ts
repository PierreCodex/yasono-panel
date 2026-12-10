// Formatos de soles, teléfono y fechas de Lima.
// Origen: copiados de `packages/core` del repo YaSonó (PierreCodex/YaSon-), sin cambios de comportamiento:
// - `formatSoles` ← `packages/core/src/todayPayments.ts`
// - `parseSolesToCents` ← `packages/core/src/money.ts`
// - `formatYapePhone` y `normalizeYapePhone` ← `packages/core/src/renewal.ts`
// - `limaDate` ← `packages/core/src/paymentHistory.ts`
// Si cambian allá, se copian de nuevo aquí con sus tests. El resto (etiquetas de fecha y nombre corto) es del panel.

/** Lima está en UTC-5 todo el año (sin horario de verano). */
const LIMA_OFFSET_MS = 5 * 60 * 60 * 1000;

/** `125050` → `S/ 1,250.50`. Solo para mostrar: nunca pasa por `float`. */
export function formatSoles(cents: number): string {
  const safe = Number.isSafeInteger(cents) ? Math.abs(cents) : 0;
  const soles = Math.floor(safe / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const decimals = String(safe % 100).padStart(2, '0');
  return `${cents < 0 ? '-' : ''}S/ ${soles}.${decimals}`;
}

// `S/` opcional; parte entera sin ceros a la izquierda (solo `0` suelto), con comas de miles bien agrupadas
// o sin ellas; 0, 1 o 2 decimales.
const SOLES = /^(?:S\/\s?)?(0|[1-9]\d{0,2}(?:,\d{3})+|[1-9]\d*)(?:\.(\d{1,2}))?$/;

/**
 * `S/ 0.1` → 10, `S/ 25.50` → 2550, `S/ 1,250.00` → 125000, `1250` → 125000.
 * Devuelve `null` si el texto no es un monto válido, es cero o no cabe en un entero seguro.
 */
export function parseSolesToCents(text: string): number | null {
  const m = SOLES.exec(text.trim());
  if (!m) return null;
  const [, integerPart = '', decimals = ''] = m;
  const soles = Number(integerPart.replace(/,/g, ''));
  const cents = soles * 100 + Number(decimals.padEnd(2, '0'));
  return Number.isSafeInteger(soles) && Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

/** `987654321` → `987 654 321`. Un número que no tiene 9 dígitos se devuelve solo con sus dígitos. */
export function formatYapePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length === 9 ? `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}` : digits;
}

/**
 * Número de Yape peruano en solo dígitos: quita lo que no es dígito y el `51` de Perú si quedan 11; debe quedar
 * `9XXXXXXXX`. Null si no.
 */
export function normalizeYapePhone(phone: string): string | null {
  let digits = phone.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('51')) digits = digits.slice(2);
  return /^9\d{8}$/.test(digits) ? digits : null;
}

/** Fecha de Lima de un instante: año, mes (0–11), día del mes (1–31) y día de la semana (0 = domingo). */
export type LimaDate = { year: number; month: number; day: number; weekday: number };

export function limaDate(receivedAt: string | number): LimaDate | null {
  const ms = typeof receivedAt === 'number' ? receivedAt : Date.parse(receivedAt);
  if (Number.isNaN(ms)) return null;
  const local = new Date(ms - LIMA_OFFSET_MS);
  return {
    year: local.getUTCFullYear(),
    month: local.getUTCMonth(),
    day: local.getUTCDate(),
    weekday: local.getUTCDay(),
  };
}

// ── Del panel ──

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre',
  'Diciembre',
];

/** Fecha de Lima: `8 dic 2027`. `—` si no hay fecha o no se puede leer. */
export function formatLimaDate(iso: string | null | undefined): string {
  const d = iso ? limaDate(iso) : null;
  return d ? `${d.day} ${MONTHS[d.month]} ${d.year}` : '—';
}

/** Fecha y hora de Lima (24 h): `10 dic · 10:42`. Con el año si no es el de `now` en Lima. */
export function formatLimaDateTime(iso: string | null | undefined, now: number = Date.now()): string {
  const ms = iso ? Date.parse(iso) : Number.NaN;
  if (Number.isNaN(ms)) return '—';
  const local = new Date(ms - LIMA_OFFSET_MS);
  const today = limaDate(now);
  const year = local.getUTCFullYear();
  const hh = String(local.getUTCHours()).padStart(2, '0');
  const mm = String(local.getUTCMinutes()).padStart(2, '0');
  const date = `${local.getUTCDate()} ${MONTHS[local.getUTCMonth()]}${today && today.year !== year ? ` ${year}` : ''}`;
  return `${date} · ${hh}:${mm}`;
}

/** Mes de Lima de `now`: `Diciembre 2026`. */
export function limaMonthLabel(now: number = Date.now()): string {
  const d = limaDate(now);
  return d ? `${MONTH_NAMES[d.month]} ${d.year}` : '';
}

/**
 * Nombre abreviado del pagador: el primer nombre y la inicial del siguiente (`Lucía Ramírez` → `Lucía R.`). Los
 * asteriscos con que Yape oculta parte del nombre se quitan. `—` si no hay nombre.
 */
export function shortName(name: string | null | undefined): string {
  const words = (name ?? '').replace(/\*/g, '').trim().split(/\s+/).filter(Boolean);
  const [first, second] = words;
  if (!first) return '—';
  return second ? `${first} ${second.charAt(0).toUpperCase()}.` : first;
}

/** Iniciales para el monograma: `Bodega Lucho` → `BL`. */
export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');
}

/** Céntimos a texto editable en soles: `2000` → `20.00`. */
export function centsToInput(cents: number | null | undefined): string {
  if (cents == null || !Number.isSafeInteger(cents)) return '';
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
}

/** Texto sin tildes y en minúsculas, para buscar. */
export function normalizeSearch(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}
