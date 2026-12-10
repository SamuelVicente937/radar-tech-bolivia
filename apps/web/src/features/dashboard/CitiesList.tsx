import type { CityStats } from '@radar/shared';
import { cityLabel, formatNumber } from '../../lib/format';

interface CitiesListProps {
  cities: CityStats[];
}

/** Jobs per city with the skills each city asks for most. */
export function CitiesList({ cities }: CitiesListProps) {
  return (
    <ul className="divide-y divide-slate-200 dark:divide-night-line">
      {cities.map((city) => (
        <li key={city.city ?? 'none'} className="space-y-2 py-3 first:pt-0 last:pb-0">
          <p className="flex items-baseline justify-between gap-3">
            <span className="font-medium">{cityLabel(city.city)}</span>
            <span className="text-sm tabular-nums text-slate-600 dark:text-slate-400">
              {formatNumber(city.count)} ofertas
            </span>
          </p>
          {city.topSkills.length > 0 && (
            <ul
              className="flex flex-wrap gap-1.5"
              aria-label={`Skills más pedidas en ${cityLabel(city.city)}`}
            >
              {city.topSkills.map((skill) => (
                <li
                  key={skill.slug}
                  className="rounded bg-slate-100 px-2 py-0.5 text-xs dark:bg-night"
                >
                  {skill.name}{' '}
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    {skill.count}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}
