import { MODALITY, type Modality } from '@radar/shared';
import { useState, type FormEvent } from 'react';
import { DashboardFilterBar } from '../../components/filters/DashboardFilterBar';
import { Field, Select, TextInput } from '../../components/filters/fields';
import type { JobsSearch } from '../../lib/filters';
import { MODALITY_LABEL } from '../../lib/format';

type Filters = Omit<JobsSearch, 'page'>;

const MODALITY_OPTIONS = Object.values(MODALITY).map((value) => ({
  value,
  label: MODALITY_LABEL[value],
}));

interface JobFiltersProps {
  filters: Filters;
  cities: string[];
  onChange: (next: Filters) => void;
}

/** Text search (applied on submit), plus modality, internship and the shared filters. */
export function JobFilters({ filters, cities, onChange }: JobFiltersProps) {
  const [text, setText] = useState(filters.q ?? '');

  function submit(event: FormEvent): void {
    event.preventDefault();
    onChange({ ...filters, q: text.trim() || undefined });
  }

  return (
    <div className="space-y-4">
      <form role="search" onSubmit={submit} className="flex items-end gap-2">
        <Field label="Buscar ofertas" className="flex-1">
          <TextInput value={text} placeholder="Puesto, empresa o tecnología" onChange={setText} />
        </Field>
        <button
          type="submit"
          className="h-9 rounded-md bg-ink px-4 text-sm font-medium text-white hover:bg-slate-800 dark:bg-white dark:text-ink dark:hover:bg-slate-200"
        >
          Buscar
        </button>
      </form>

      <div className="grid grid-cols-2 items-start gap-3 sm:grid-cols-4">
        <Field label="Modalidad">
          <Select
            value={filters.modality}
            placeholder="Todas"
            options={MODALITY_OPTIONS}
            onChange={(value) => onChange({ ...filters, modality: value as Modality | undefined })}
          />
        </Field>
        <label className="flex h-9 items-center gap-2 self-end text-sm font-medium">
          <input
            type="checkbox"
            className="size-4 accent-aguayo-indigo"
            checked={filters.internship === true}
            onChange={(event) =>
              onChange({ ...filters, internship: event.target.checked ? true : undefined })
            }
          />
          Solo prácticas
        </label>
      </div>

      <DashboardFilterBar
        filters={{
          city: filters.city,
          seniority: filters.seniority,
          from: filters.from,
          to: filters.to,
        }}
        cities={cities}
        onChange={(next) =>
          onChange({
            ...filters,
            city: next.city,
            seniority: next.seniority,
            from: next.from,
            to: next.to,
          })
        }
      />
    </div>
  );
}
