import type { ReactNode } from 'react';
import { ApiError } from '../../lib/api';
import { cn } from '../../lib/cn';

interface BoxProps {
  className?: string;
  children: ReactNode;
}

function StateBox({ className, children }: BoxProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-start gap-3 rounded-md border border-dashed border-slate-300 p-6 text-sm dark:border-night-line',
        className,
      )}
    >
      {children}
    </div>
  );
}

interface SkeletonProps {
  className?: string;
}

/** Placeholder block shown while data loads. */
export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-md bg-slate-200 dark:bg-night-raised', className)}
    />
  );
}

interface LoadingStateProps {
  label: string;
  className?: string;
}

export function LoadingState({ label, className }: LoadingStateProps) {
  return (
    <div role="status" aria-label={label} className={cn('space-y-3', className)}>
      <Skeleton className="h-5 w-1/3" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  hint?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, hint, action, className }: EmptyStateProps) {
  return (
    <StateBox className={className}>
      <p className="font-medium">{title}</p>
      {hint && <p className="text-slate-600 dark:text-slate-400">{hint}</p>}
      {action}
    </StateBox>
  );
}

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 404)
      return 'No encontramos lo que buscas: puede que ya no esté disponible.';
    if (error.status === 400)
      return 'Algún filtro tiene un valor inválido. Revísalo y vuelve a intentarlo.';
    return `La API respondió con un error (${error.status}).`;
  }
  return 'No se pudo conectar con la API. Revisa que esté en marcha y vuelve a intentarlo.';
}

interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({ error, onRetry, className }: ErrorStateProps) {
  // Retrying a 4xx gives the same answer; only offer it for network and server errors.
  const canRetry = !(error instanceof ApiError && error.status < 500);
  return (
    <StateBox className={cn('border-aguayo-scarlet/50 dark:border-aguayo-scarlet/60', className)}>
      <p role="alert" className="font-medium text-aguayo-scarlet dark:text-red-300">
        {describeError(error)}
      </p>
      {onRetry && canRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-md border border-current px-3 py-1.5 font-medium hover:bg-slate-100 dark:hover:bg-night-raised"
        >
          Reintentar
        </button>
      )}
    </StateBox>
  );
}
