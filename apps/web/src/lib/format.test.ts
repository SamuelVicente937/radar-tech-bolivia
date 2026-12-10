import { describe, expect, it } from 'bun:test';
import {
  cityLabel,
  formatDate,
  formatNumber,
  formatPercent,
  formatSalary,
  formatWeek,
  MODALITY_LABEL,
  SENIORITY_LABEL,
} from './format';

describe('formatSalary', () => {
  it('formats a full range with the currency', () => {
    expect(formatSalary({ min: 1800, max: 2500, currency: 'USD' })).toBe('USD 1.800 – 2.500');
  });

  it('formats open-ended ranges', () => {
    expect(formatSalary({ min: 7000, max: null, currency: 'BOB' })).toBe('Desde Bs 7.000');
    expect(formatSalary({ min: null, max: 9000, currency: 'BOB' })).toBe('Hasta Bs 9.000');
  });

  it('formats a single value when min equals max', () => {
    expect(formatSalary({ min: 3000, max: 3000, currency: 'USD' })).toBe('USD 3.000');
  });

  it('returns null when there is no amount', () => {
    expect(formatSalary({ min: null, max: null, currency: null })).toBeNull();
  });
});

describe('formatNumber', () => {
  it('groups thousands with dots, Bolivian style, from four digits', () => {
    expect(formatNumber(1800)).toBe('1.800');
    expect(formatNumber(59)).toBe('59');
  });
});

describe('formatDate', () => {
  it('shows day, short month and year in Spanish', () => {
    expect(formatDate('2026-12-06T21:55:31.000Z')).toBe('6 dic 2026');
  });

  it('returns a dash when there is no date', () => {
    expect(formatDate(null)).toBe('—');
  });
});

describe('labels', () => {
  it('names a missing city as remote or unknown', () => {
    expect(cityLabel(null)).toBe('Remoto / sin ciudad');
    expect(cityLabel('La Paz')).toBe('La Paz');
  });

  it('has a Spanish label for every seniority and modality', () => {
    expect(SENIORITY_LABEL.MID).toBe('Semi senior');
    expect(MODALITY_LABEL.ONSITE).toBe('Presencial');
  });
});

describe('formatWeek', () => {
  it('shows the day and short month of a week start', () => {
    expect(formatWeek('2026-11-16')).toBe('16 nov');
  });
});

describe('formatPercent', () => {
  it('uses a decimal comma and at most one decimal', () => {
    expect(formatPercent(27.14)).toBe('27,1 %');
    expect(formatPercent(100)).toBe('100 %');
  });
});
