import type { JobDetail } from '@radar/shared';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { QueryView } from '../components/feedback/QueryView';
import { JobMeta, SkillBadges } from '../features/jobs/JobParts';
import { api } from '../lib/api';
import { formatPercent } from '../lib/format';
import { originalOfferLabel } from '../lib/source';

function JobBody({ job }: { job: JobDetail }) {
  const required = job.skills.filter((skill) => skill.required);
  const desirable = job.skills.filter((skill) => !skill.required);

  return (
    <article className="space-y-8">
      <header className="space-y-3">
        <h1 className="font-wide text-3xl font-extrabold tracking-tight sm:text-4xl">
          {job.title}
        </h1>
        {job.company && <p className="text-lg font-medium">{job.company}</p>}
        <JobMeta job={job} />
        {job.duplicateOfId && (
          <p className="text-sm">
            Esta oferta parece repetida.{' '}
            <Link
              to={`/jobs/${job.duplicateOfId}`}
              className="font-medium underline underline-offset-4"
            >
              Ver la publicación original
            </Link>
          </p>
        )}
      </header>

      <section className="max-w-prose space-y-2">
        <h2 className="text-base font-bold">Resumen</h2>
        <p className="leading-relaxed">{job.summary ?? 'Esta oferta no tiene resumen.'}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Resumen generado con IA a partir de la oferta. Revisa la publicación original antes de
          postular.
        </p>
      </section>

      {required.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-base font-bold">Skills requeridas</h2>
          <SkillBadges skills={required} />
        </section>
      )}
      {desirable.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-base font-bold">Skills deseables</h2>
          <SkillBadges skills={desirable} />
        </section>
      )}

      <a
        href={job.url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-block rounded-md bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-white dark:text-ink dark:hover:bg-slate-200"
      >
        {originalOfferLabel(job.source)}
      </a>
    </article>
  );
}

function SimilarJobs({ id }: { id: string }) {
  const similar = useQuery({ queryKey: ['similar', id], queryFn: () => api.similar(id) });

  return (
    <section className="space-y-4">
      <h2 className="text-lg font-bold">Ofertas parecidas</h2>
      <QueryView
        query={similar}
        loadingLabel="Buscando ofertas parecidas"
        isEmpty={(data) => data.items.length === 0}
        emptyTitle="No encontramos ofertas parecidas."
        emptyHint="Aparecen cuando hay otras ofertas con un perfil similar."
      >
        {(data) => (
          <ul className="grid gap-4 sm:grid-cols-2">
            {data.items.map((job) => (
              <li
                key={job.id}
                className="space-y-1 rounded-lg bg-white p-4 ring-1 ring-slate-200 dark:bg-night-raised dark:ring-night-line"
              >
                <Link to={`/jobs/${job.id}`} className="font-bold leading-snug hover:underline">
                  {job.title}
                </Link>
                {job.company && (
                  <p className="text-sm text-slate-700 dark:text-slate-300">{job.company}</p>
                )}
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Similitud {formatPercent(Math.max(0, job.similarity) * 100)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </QueryView>
    </section>
  );
}

/** Container: one job with its AI summary, skills, original link and similar jobs. */
export function JobDetailPage() {
  const { id = '' } = useParams();
  const job = useQuery({ queryKey: ['job', id], queryFn: () => api.job(id) });

  return (
    <div className="space-y-12">
      <Link to="/jobs" className="inline-block text-sm font-medium underline underline-offset-4">
        Volver a las ofertas
      </Link>
      <QueryView query={job} loadingLabel="Cargando la oferta">
        {(data) => <JobBody job={data} />}
      </QueryView>
      {job.isSuccess && <SimilarJobs id={id} />}
    </div>
  );
}
