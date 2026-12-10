import { useQuery } from '@tanstack/react-query';
import { QueryView } from '../components/feedback/QueryView';
import { DashboardFilterBar } from '../components/filters/DashboardFilterBar';
import { CitiesList } from '../features/dashboard/CitiesList';
import { KpiStrip } from '../features/dashboard/KpiStrip';
import { ModalityBar } from '../features/dashboard/ModalityBar';
import { Panel } from '../features/dashboard/Panel';
import { RankedBars } from '../features/dashboard/RankedBars';
import { TrendsChart } from '../features/dashboard/TrendsChart';
import { api } from '../lib/api';
import { formatPercent } from '../lib/format';
import { useDashboardFilters } from '../lib/url-state';

const TOP_SKILLS = 10;
const TOP_COMPANIES = 8;

/** Container: reads the URL filters and feeds every panel its own query. */
export function DashboardPage() {
  const [filters, setFilters] = useDashboardFilters();
  const trendsFilters = { city: filters.city, seniority: filters.seniority };

  const overview = useQuery({
    queryKey: ['overview', filters],
    queryFn: () => api.overview(filters),
  });
  const topSkills = useQuery({
    queryKey: ['top-skills', filters],
    queryFn: () => api.topSkills(filters, TOP_SKILLS),
  });
  const companies = useQuery({
    queryKey: ['companies', filters],
    queryFn: () => api.companies(filters, TOP_COMPANIES),
  });
  const trends = useQuery({
    queryKey: ['trends', trendsFilters],
    queryFn: () => api.trends(trendsFilters),
  });
  const byCity = useQuery({ queryKey: ['by-city', filters], queryFn: () => api.byCity(filters) });
  // The city filter lists every city with jobs, whatever the other filters say.
  const allCities = useQuery({ queryKey: ['by-city', {}], queryFn: () => api.byCity({}) });
  const cityOptions = (allCities.data?.items ?? []).flatMap((item) =>
    item.city ? [item.city] : [],
  );

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="font-wide text-3xl font-extrabold tracking-tight sm:text-4xl">
          Qué pide hoy el mercado tech en Bolivia
        </h1>
        <p className="max-w-prose text-slate-600 dark:text-slate-400">
          Ofertas abiertas a Bolivia, leídas y clasificadas con IA: qué skills se piden, quién
          contrata y cómo cambia la demanda.
        </p>
      </div>

      <DashboardFilterBar filters={filters} cities={cityOptions} onChange={setFilters} />

      <QueryView
        query={overview}
        loadingLabel="Cargando cifras"
        isEmpty={(data) => data.totalJobs === 0}
      >
        {(data) => <KpiStrip overview={data} />}
      </QueryView>

      <div className="grid gap-6 lg:grid-cols-12">
        <Panel
          title="Skills más pedidas"
          caption="Número de ofertas que piden cada skill."
          className="lg:col-span-7"
        >
          <QueryView
            query={topSkills}
            loadingLabel="Cargando skills"
            isEmpty={(data) => data.items.length === 0}
          >
            {(data) => (
              <RankedBars
                caption="Skills más pedidas"
                unit="ofertas"
                items={data.items.map((item) => ({
                  label: item.name,
                  value: item.count,
                  detail: `${formatPercent(item.percent)} de las ofertas`,
                }))}
              />
            )}
          </QueryView>
        </Panel>

        <Panel
          title="Empresas que más publican"
          caption="Número de ofertas por empresa."
          className="lg:col-span-5"
        >
          <QueryView
            query={companies}
            loadingLabel="Cargando empresas"
            isEmpty={(data) => data.items.length === 0}
          >
            {(data) => (
              <RankedBars
                caption="Empresas que más publican"
                unit="ofertas"
                items={data.items.map((item) => ({ label: item.name, value: item.count }))}
              />
            )}
          </QueryView>
        </Panel>

        <Panel
          title="Ofertas por semana"
          caption="Últimas 12 semanas; la última está en curso. El rango de fechas no aplica aquí, la ciudad y el seniority sí."
          className="lg:col-span-12"
        >
          <QueryView
            query={trends}
            loadingLabel="Cargando tendencias"
            isEmpty={(data) => data.jobs.every((point) => point.count === 0)}
            emptyTitle="No hay ofertas publicadas en las últimas 12 semanas."
          >
            {(data) => <TrendsChart trends={data} />}
          </QueryView>
        </Panel>

        <Panel title="Modalidad" caption="Reparto de las ofertas." className="lg:col-span-5">
          <QueryView
            query={overview}
            loadingLabel="Cargando modalidad"
            isEmpty={(data) => data.totalJobs === 0}
          >
            {(data) => <ModalityBar modality={data.modality} />}
          </QueryView>
        </Panel>

        <Panel
          title="Ofertas por ciudad"
          caption="Con las cinco skills más pedidas en cada una."
          className="lg:col-span-7"
        >
          <QueryView
            query={byCity}
            loadingLabel="Cargando ciudades"
            isEmpty={(data) => data.items.length === 0}
          >
            {(data) => <CitiesList cities={data.items} />}
          </QueryView>
        </Panel>
      </div>
    </div>
  );
}
