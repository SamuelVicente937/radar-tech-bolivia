import { useSearchParams } from 'react-router';
import {
  parseDashboardFilters,
  parseJobsSearch,
  toSearchParams,
  type DashboardFilters,
  type JobsSearch,
} from './filters';

/** Dashboard filters stored in the URL, so a filtered view can be shared or bookmarked. */
export function useDashboardFilters(): [DashboardFilters, (next: DashboardFilters) => void] {
  const [params, setParams] = useSearchParams();
  const setFilters = (next: DashboardFilters) => setParams(toSearchParams(next), { replace: true });
  return [parseDashboardFilters(params), setFilters];
}

/** Job search stored in the URL. Changing any filter goes back to page 1. */
export function useJobsSearch(): {
  search: JobsSearch;
  setFilters: (next: Omit<JobsSearch, 'page'>) => void;
  setPage: (page: number) => void;
} {
  const [params, setParams] = useSearchParams();
  const search = parseJobsSearch(params);

  return {
    search,
    setFilters: (next) =>
      setParams(toSearchParams({ ...next, page: undefined }), { replace: true }),
    setPage: (page) => setParams(toSearchParams({ ...search, page: page > 1 ? page : undefined })),
  };
}
