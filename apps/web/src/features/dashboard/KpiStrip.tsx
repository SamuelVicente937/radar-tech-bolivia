import type { StatsOverview } from '@radar/shared';
import { formatNumber, formatPercent } from '../../lib/format';

interface KpiStripProps {
  overview: StatsOverview;
}

/** The four headline figures, read left to right in one band rather than four boxes. */
export function KpiStrip({ overview }: KpiStripProps) {
  const figures = [
    { label: 'Ofertas', value: formatNumber(overview.totalJobs) },
    { label: 'Empresas que publican', value: formatNumber(overview.totalCompanies) },
    { label: 'Publicadas en los últimos 7 días', value: formatNumber(overview.jobsLastWeek) },
    { label: 'Ofertas remotas', value: formatPercent(overview.remotePercent) },
  ];

  return (
    <dl className="grid grid-cols-2 gap-y-6 border-y border-slate-300 py-5 lg:grid-cols-4 lg:divide-x lg:divide-slate-300 dark:border-night-line lg:dark:divide-night-line">
      {figures.map((figure) => (
        <div key={figure.label} className="flex flex-col-reverse gap-1 pr-4 lg:px-6 lg:first:pl-0">
          <dt className="text-sm text-slate-600 dark:text-slate-400">{figure.label}</dt>
          <dd className="font-wide text-4xl font-extrabold tabular-nums tracking-tight">
            {figure.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
