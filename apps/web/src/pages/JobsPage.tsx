import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { QueryView } from '../components/feedback/QueryView';
import { JobFilters } from '../features/jobs/JobFilters';
import { JobMeta, SkillBadges } from '../features/jobs/JobParts';
import { api } from '../lib/api';
import { formatNumber } from '../lib/format';
import { useJobsSearch } from '../lib/url-state';

/** Container: the job list with search, filters and pagination, all kept in the URL. */
export function JobsPage() {
  const { search, setFilters, setPage } = useJobsSearch();
  const { page, ...filters } = search;

  const jobs = useQuery({
    queryKey: ['jobs', search],
    queryFn: () => api.jobs(search),
    placeholderData: keepPreviousData,
  });
  const allCities = useQuery({ queryKey: ['by-city', {}], queryFn: () => api.byCity({}) });
  const cityOptions = (allCities.data?.items ?? []).flatMap((item) =>
    item.city ? [item.city] : [],
  );

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="font-wide text-3xl font-extrabold tracking-tight sm:text-4xl">Ofertas</h1>
        <p className="max-w-prose text-slate-600 dark:text-slate-400">
          Las más recientes primero. Toca una skill para ver solo las ofertas que la piden.
        </p>
      </div>

      <JobFilters
        key={filters.q ?? ''}
        filters={filters}
        cities={cityOptions}
        onChange={setFilters}
      />

      {filters.skill && (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          Mostrando ofertas que piden <strong>{filters.skill}</strong>
          <button
            type="button"
            onClick={() => setFilters({ ...filters, skill: undefined })}
            className="font-medium underline underline-offset-4"
          >
            Quitar skill
          </button>
        </p>
      )}

      <QueryView
        query={jobs}
        loadingLabel="Cargando ofertas"
        isEmpty={(data) => data.items.length === 0}
        emptyTitle="Ninguna oferta coincide con tu búsqueda."
        emptyHint="Prueba con otras palabras o quita algún filtro."
      >
        {(data) => (
          <section aria-label="Resultados" className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {formatNumber(data.total)} {data.total === 1 ? 'oferta' : 'ofertas'}
            </p>
            <ul className="divide-y divide-slate-200 border-y border-slate-200 dark:divide-night-line dark:border-night-line">
              {data.items.map((job) => (
                <li key={job.id} className="space-y-2 py-4">
                  <div>
                    <Link
                      to={`/jobs/${job.id}`}
                      className="text-lg font-bold leading-snug hover:underline"
                    >
                      {job.title}
                    </Link>
                    {job.company && (
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                        {job.company}
                      </p>
                    )}
                  </div>
                  <JobMeta job={job} />
                  <SkillBadges
                    skills={job.skills}
                    activeSlug={filters.skill}
                    onSelect={(skill) => setFilters({ ...filters, skill })}
                  />
                </li>
              ))}
            </ul>
            {data.totalPages > 1 && (
              <nav aria-label="Paginación" className="flex items-center justify-between gap-4">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                  className="rounded-md px-3 py-1.5 text-sm font-medium ring-1 ring-slate-300 disabled:opacity-40 dark:ring-night-line"
                >
                  Anterior
                </button>
                <span className="text-sm text-slate-600 dark:text-slate-400">
                  Página {data.page} de {data.totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= data.totalPages}
                  onClick={() => setPage(page + 1)}
                  className="rounded-md px-3 py-1.5 text-sm font-medium ring-1 ring-slate-300 disabled:opacity-40 dark:ring-night-line"
                >
                  Siguiente
                </button>
              </nav>
            )}
          </section>
        )}
      </QueryView>
    </div>
  );
}
