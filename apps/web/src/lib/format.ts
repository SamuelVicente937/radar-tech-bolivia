import type { ExtractedSalary, Modality, SalaryCurrency, Seniority } from '@radar/shared';

const LOCALE = 'es-BO';

export const SENIORITY_LABEL: Record<Seniority, string> = {
  INTERN: 'Práctica',
  JUNIOR: 'Junior',
  MID: 'Semi senior',
  SENIOR: 'Senior',
  LEAD: 'Lead',
  UNKNOWN: 'Sin especificar',
};

export const MODALITY_LABEL: Record<Modality, string> = {
  REMOTE: 'Remoto',
  HYBRID: 'Híbrido',
  ONSITE: 'Presencial',
  UNKNOWN: 'Sin especificar',
};

const CURRENCY_LABEL: Record<SalaryCurrency, string> = {
  BOB: 'Bs',
  USD: 'USD',
};

export const NO_CITY_LABEL = 'Remoto / sin ciudad';

// Spanish locales skip grouping below 10.000 by default; Bolivian salaries read better with it.
const numberFormat = new Intl.NumberFormat(LOCALE, { useGrouping: 'always' });
const decimalFormat = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });
const dateFormat = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

/** One decimal at most, Spanish decimal comma: 27.1 → "27,1 %". */
export function formatPercent(value: number): string {
  return `${decimalFormat.format(value)} %`;
}

export function formatDate(iso: string | null): string {
  if (!iso) return '—';
  return dateFormat.format(new Date(iso)).replace('.', '');
}

const weekFormat = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

/** A week start (`YYYY-MM-DD`, UTC Monday) as "16 nov". */
export function formatWeek(isoDate: string): string {
  return weekFormat.format(new Date(`${isoDate}T00:00:00.000Z`)).replace('.', '');
}

export function formatSalary(salary: ExtractedSalary): string | null {
  const { min, max, currency } = salary;
  if (min === null && max === null) return null;
  const unit = currency ? `${CURRENCY_LABEL[currency]} ` : '';
  if (min !== null && max !== null) {
    return min === max
      ? `${unit}${formatNumber(min)}`
      : `${unit}${formatNumber(min)} – ${formatNumber(max)}`;
  }
  if (min !== null) return `Desde ${unit}${formatNumber(min)}`;
  return `Hasta ${unit}${formatNumber(max ?? 0)}`;
}

export function cityLabel(city: string | null): string {
  return city ?? NO_CITY_LABEL;
}
