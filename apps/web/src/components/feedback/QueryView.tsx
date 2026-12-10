import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { EmptyState, ErrorState, LoadingState } from './states';

interface QueryViewProps<T> {
  query: UseQueryResult<T>;
  /** Accessible name of the loading placeholder. */
  loadingLabel: string;
  isEmpty?: (data: T) => boolean;
  emptyTitle?: string;
  emptyHint?: string;
  children: (data: T) => ReactNode;
}

/** Renders the loading, error, empty or data state of a query: every view uses all four. */
export function QueryView<T>({
  query,
  loadingLabel,
  isEmpty,
  emptyTitle = 'No hay datos para estos filtros.',
  emptyHint = 'Prueba con un rango de fechas más amplio o quita algún filtro.',
  children,
}: QueryViewProps<T>) {
  if (query.isPending) return <LoadingState label={loadingLabel} />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (isEmpty?.(query.data)) return <EmptyState title={emptyTitle} hint={emptyHint} />;
  return <>{children(query.data)}</>;
}
