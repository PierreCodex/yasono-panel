// Los casos de `formatSoles`, `parseSolesToCents`, `formatYapePhone`, `normalizeYapePhone` y `limaDate` son los de
// `packages/core` (YaSonó), copiados junto con las funciones.
import { describe, expect, it } from 'vitest';

import {
  centsToInput,
  formatLimaDate,
  formatLimaDateTime,
  formatSoles,
  formatYapePhone,
  initials,
  limaDate,
  limaMonthLabel,
  normalizeSearch,
  normalizeYapePhone,
  parseSolesToCents,
  shortName,
} from './format.ts';

describe('formatSoles (de packages/core)', () => {
  it.each([
    [0, 'S/ 0.00'],
    [10, 'S/ 0.10'],
    [1850, 'S/ 18.50'],
    [125050, 'S/ 1,250.50'],
    [123456789, 'S/ 1,234,567.89'],
  ])('%i → %s', (cents, text) => {
    expect(formatSoles(cents)).toBe(text);
  });
});

describe('parseSolesToCents (de packages/core)', () => {
  it.each([
    ['S/ 0.1', 10],
    ['S/ 25.50', 2550],
    ['S/ 1,250.00', 125000],
    ['S/1250.05', 125005],
    ['0.01', 1],
    [' 7.5 ', 750],
    ['20', 2000],
  ])('%s → %i', (text, cents) => {
    expect(parseSolesToCents(text)).toBe(cents);
  });

  it.each(['', 'S/', 'S/ abc', 'S/ 1.234', 'S/ .5', 'S/ 12,50', 'S/ -5', 'S/ 0', 'S/ 0.00', 'S/ 007', '1e3'])(
    'rechaza %j',
    (text) => {
      expect(parseSolesToCents(text)).toBeNull();
    },
  );

  it('rechaza montos que no caben en un entero seguro', () => {
    expect(parseSolesToCents('S/ 99999999999999999')).toBeNull();
  });
});

describe('teléfono de Yape (de packages/core)', () => {
  it('número de Yape en grupos de 3', () => {
    expect(formatYapePhone('987654321')).toBe('987 654 321');
    expect(formatYapePhone('987 654 321')).toBe('987 654 321');
    expect(formatYapePhone('+51 1234')).toBe('511234');
  });

  it('normaliza: quita espacios y el 51 de Perú', () => {
    expect(normalizeYapePhone('987 654 321')).toBe('987654321');
    expect(normalizeYapePhone('+51 987654321')).toBe('987654321');
    expect(normalizeYapePhone('51987654321')).toBe('987654321');
  });

  it('solo 9 dígitos que empiezan en 9', () => {
    expect(normalizeYapePhone('887654321')).toBeNull();
    expect(normalizeYapePhone('98765432')).toBeNull();
    expect(normalizeYapePhone('+1 9876543210')).toBeNull();
  });
});

describe('fechas de Lima', () => {
  it('limaDate usa el día de Lima, no el de UTC (de packages/core)', () => {
    // 2026-12-13 23:59 de Lima = 2026-12-14 04:59 UTC.
    expect(limaDate('2026-12-14T04:59:00Z')).toEqual({ year: 2026, month: 11, day: 13, weekday: 0 });
    expect(limaDate(Date.parse('2026-12-14T04:59:00Z'))).toEqual({ year: 2026, month: 11, day: 13, weekday: 0 });
    expect(limaDate('nope')).toBeNull();
  });

  it('fecha corta de Lima', () => {
    expect(formatLimaDate('2027-12-08T15:00:00Z')).toBe('8 dic 2027');
    expect(formatLimaDate('2027-01-01T04:00:00Z')).toBe('31 dic 2026');
    expect(formatLimaDate(null)).toBe('—');
    expect(formatLimaDate('nope')).toBe('—');
  });

  it('fecha y hora de Lima en 24 h, con el año solo si no es el actual', () => {
    const now = Date.parse('2026-12-10T16:00:00Z');
    expect(formatLimaDateTime('2026-12-10T15:42:00Z', now)).toBe('10 dic · 10:42');
    expect(formatLimaDateTime('2026-12-10T04:05:00Z', now)).toBe('9 dic · 23:05');
    expect(formatLimaDateTime('2025-03-01T20:00:00Z', now)).toBe('1 mar 2025 · 15:00');
    expect(formatLimaDateTime(undefined, now)).toBe('—');
  });

  it('mes de Lima', () => {
    expect(limaMonthLabel(Date.parse('2026-12-10T16:00:00Z'))).toBe('Diciembre 2026');
    expect(limaMonthLabel(Date.parse('2027-01-01T04:00:00Z'))).toBe('Diciembre 2026');
  });
});

describe('textos del panel', () => {
  it('nombre abreviado del pagador', () => {
    expect(shortName('Lucía Ramírez Pérez')).toBe('Lucía R.');
    expect(shortName('Ana Lop*')).toBe('Ana L.');
    expect(shortName('  María  ')).toBe('María');
    expect(shortName(null)).toBe('—');
    expect(shortName('***')).toBe('—');
  });

  it('iniciales del monograma', () => {
    expect(initials('Bodega Lucho')).toBe('BL');
    expect(initials('ferretería el tornillo')).toBe('FE');
  });

  it('céntimos a texto editable', () => {
    expect(centsToInput(2000)).toBe('20.00');
    expect(centsToInput(5)).toBe('0.05');
    expect(centsToInput(null)).toBe('');
  });

  it('búsqueda sin tildes', () => {
    expect(normalizeSearch('Juguería ÁNDEN')).toBe('jugueria anden');
  });
});
