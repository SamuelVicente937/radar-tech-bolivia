import { SENIORITY, type Seniority } from '@radar/shared';
import type { DashboardFilters } from '../../lib/filters';
import { SENIORITY_LABEL } from '../../lib/format';
import { DateInput, Field, Select, type Option } from './fields';

const SENIORITY_OPTIONS: Option[] = Object.values(SENIORITY).map((value) => ({
  value,
  label: SENIORITY_LABEL[value],
}));

interface DashboardFilterBarProps {
  filters: DashboardFilters;
  /** Cities that have at least one job; empty while every job is remote or without a city. */
  cities: string[];
  onChange: (next: DashboardFilters) => void;
}

/** City, seniority and date range: the filters shared by the dashboard and the job list. */
export function DashboardFilterBar({ filters, cities, onChange }: DashboardFilterBarProps) {
  const hasFilters = Object.values(filters).some((value) => value !== undefined);
  const noCities = cities.length === 0;

  return (
    <div className="grid grid-cols-2 items-start gap-3 sm:grid-cols-4 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]">
      <Field
        label="Ciudad"
        hint={noCities ? 'Todas las ofertas son remotas por ahora.' : undefined}
      >
        <Select
          value={filters.city}
          placeholder="Todas"
          disabled={noCities}
          options={cities.map((city) => ({ value: city, label: city }))}
          onChange={(city) => onChange({ ...filters, city })}
        />
      </Field>
      <Field label="Seniority">
        <Select
          value={filters.seniority}
          placeholder="Todos"
          options={SENIORITY_OPTIONS}
          onChange={(value) => onChange({ ...filters, seniority: value as Seniority | undefined })}
        />
      </Field>
      <Field label="Desde">
        <DateInput
          value={filters.from}
          max={filters.to}
          onChange={(from) => onChange({ ...filters, from })}
        />
      </Field>
      <Field label="Hasta">
        <DateInput
          value={filters.to}
          min={filters.from}
          onChange={(to) => onChange({ ...filters, to })}
        />
      </Field>
      {hasFilters && (
        <button
          type="button"
          onClick={() => onChange({})}
          className="col-span-2 h-9 self-end rounded-md px-3 text-sm font-medium text-slate-600 underline underline-offset-4 hover:text-ink sm:col-span-4 sm:justify-self-start lg:col-span-1 dark:text-slate-300 dark:hover:text-white"
        >
          Quitar filtros
        </button>
      )}
    </div>
  );
}
