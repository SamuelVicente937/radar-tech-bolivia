import { useMutation } from '@tanstack/react-query';
import { LoadingState } from '../components/feedback/states';
import { CvForm } from '../features/match/CvForm';
import { matchErrorMessage } from '../features/match/cv-input';
import { MatchResults } from '../features/match/MatchResults';
import { api, type CvInput } from '../lib/api';

/** Container: sends the CV to POST /match and shows the ranking and the missing skills. */
export function MatchPage() {
  const match = useMutation({ mutationFn: (cv: CvInput) => api.match(cv) });

  return (
    <div className="space-y-10">
      <div className="space-y-2">
        <h1 className="font-wide text-3xl font-extrabold tracking-tight sm:text-4xl">
          Match de CV
        </h1>
        <p className="max-w-prose text-slate-600 dark:text-slate-400">
          Sube tu CV y te mostramos las ofertas que mejor encajan con tu perfil, las skills que ya
          tienes para cada una y las que te faltan.
        </p>
      </div>

      <CvForm isPending={match.isPending} onSubmit={(cv) => match.mutate(cv)} />

      {match.isPending && (
        <div className="space-y-2">
          <LoadingState label="Analizando tu CV" />
          <p className="text-sm text-slate-500 dark:text-slate-400">
            La IA está leyendo tu CV: suele tardar unos segundos.
          </p>
        </div>
      )}
      {match.isError && (
        <p
          role="alert"
          className="rounded-md border border-dashed border-aguayo-scarlet/50 p-6 text-sm font-medium text-aguayo-scarlet dark:border-aguayo-scarlet/60 dark:text-red-300"
        >
          {matchErrorMessage(match.error)}
        </p>
      )}
      {match.isSuccess && <MatchResults result={match.data} />}
    </div>
  );
}
