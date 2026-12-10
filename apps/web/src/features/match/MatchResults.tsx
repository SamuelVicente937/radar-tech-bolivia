import type { CvSkill, JobSkillItem, MatchItem, MatchResponse, MissingSkill } from '@radar/shared';
import { Link } from 'react-router';
import { EmptyState } from '../../components/feedback/states';
import { formatPercent } from '../../lib/format';
import { JobMeta, SkillBadges } from '../jobs/JobParts';

const asBadges = (skills: CvSkill[]): JobSkillItem[] =>
  skills.map((skill) => ({ ...skill, required: true }));

function CvSkills({ skills }: { skills: CvSkill[] }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-bold">Skills que detectamos en tu CV</h2>
      {skills.length > 0 ? (
        <SkillBadges skills={asBadges(skills)} />
      ) : (
        <p className="max-w-prose text-sm text-slate-600 dark:text-slate-400">
          No reconocimos skills técnicas del catálogo, así que el ranking usa solo la similitud de
          tu perfil con cada oferta. Prueba a listar tus tecnologías de forma explícita.
        </p>
      )}
    </section>
  );
}

function SkillsToLearn({ skills, total }: { skills: MissingSkill[]; total: number }) {
  if (skills.length === 0) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold">Lo que más te conviene aprender</h2>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Skills que piden tus ofertas más compatibles y que no aparecen en tu CV.
      </p>
      <ol className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
        {skills.map((skill) => (
          <li key={skill.slug} className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-medium">{skill.name}</span>
            <span className="text-slate-500 tabular-nums dark:text-slate-400">
              {skill.jobs} de {total} ofertas
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ScoreBar({ score }: { score: number }) {
  const percent = Math.max(0, Math.min(1, score)) * 100;
  return (
    <div className="flex items-center gap-3">
      <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-200 dark:bg-night-line">
        <div className="h-full rounded-full bg-aguayo-teal" style={{ width: `${percent}%` }} />
      </div>
      <span className="text-sm font-bold tabular-nums">{formatPercent(percent)}</span>
    </div>
  );
}

function MatchCard({ item, rank }: { item: MatchItem; rank: number }) {
  return (
    <li className="space-y-3 rounded-lg bg-white p-4 ring-1 ring-slate-200 dark:bg-night-raised dark:ring-night-line">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">#{rank}</p>
          <Link to={`/jobs/${item.id}`} className="font-bold leading-snug hover:underline">
            {item.title}
          </Link>
          {item.company && (
            <p className="text-sm text-slate-700 dark:text-slate-300">{item.company}</p>
          )}
        </div>
        <div aria-label="Compatibilidad">
          <ScoreBar score={item.score} />
        </div>
      </div>
      <JobMeta job={item} />
      {item.matchedSkills.length > 0 && (
        <div className="space-y-1.5">
          <h3 className="text-xs font-bold uppercase tracking-wide text-aguayo-teal dark:text-teal-300">
            Tienes
          </h3>
          <SkillBadges skills={item.matchedSkills} />
        </div>
      )}
      {item.missingSkills.length > 0 && (
        <div className="space-y-1.5">
          <h3 className="text-xs font-bold uppercase tracking-wide text-aguayo-scarlet dark:text-red-300">
            Te faltan
          </h3>
          <SkillBadges skills={item.missingSkills} />
        </div>
      )}
    </li>
  );
}

/** The CV's skills, what to learn next and the ranked jobs. */
export function MatchResults({ result }: { result: MatchResponse }) {
  if (result.items.length === 0) {
    return (
      <EmptyState
        title="Todavía no hay ofertas para comparar con tu CV."
        hint="Vuelve cuando el radar haya procesado ofertas."
      />
    );
  }
  return (
    <div className="space-y-10">
      <CvSkills skills={result.cvSkills} />
      <SkillsToLearn skills={result.topMissingSkills} total={result.items.length} />
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold">Ofertas más compatibles</h2>
          <p className="max-w-prose text-sm text-slate-600 dark:text-slate-400">
            Compatibilidad = 60 % parecido entre tu perfil y la oferta + 40 % de sus skills
            requeridas que ya tienes. Las deseables se marcan con borde.
          </p>
        </div>
        <ol className="space-y-4">
          {result.items.map((item, index) => (
            <MatchCard key={item.id} item={item} rank={index + 1} />
          ))}
        </ol>
      </section>
    </div>
  );
}
