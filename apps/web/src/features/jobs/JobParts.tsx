import type { JobListItem, JobSkillItem } from '@radar/shared';
import { cn } from '../../lib/cn';
import {
  cityLabel,
  formatDate,
  formatSalary,
  MODALITY_LABEL,
  SENIORITY_LABEL,
} from '../../lib/format';

interface JobMetaProps {
  job: JobListItem;
  className?: string;
}

/** Company, place, modality, seniority, salary and date: the facts a job seeker scans first. */
export function JobMeta({ job, className }: JobMetaProps) {
  const salary = formatSalary(job.salary);
  const facts = [
    // A remote job without a city says it once, through the modality.
    ...(job.city || job.modality !== 'REMOTE'
      ? [{ label: 'Ubicación', value: cityLabel(job.city) }]
      : []),
    { label: 'Modalidad', value: MODALITY_LABEL[job.modality] },
    { label: 'Seniority', value: job.isInternship ? 'Práctica' : SENIORITY_LABEL[job.seniority] },
    { label: 'Salario mensual', value: salary ?? 'No publicado' },
    { label: 'Publicada', value: formatDate(job.publishedAt) },
  ];

  return (
    <dl className={cn('flex flex-wrap gap-x-5 gap-y-1 text-sm', className)}>
      {facts.map((fact) => (
        <div key={fact.label} className="flex gap-1.5">
          <dt className="sr-only">{fact.label}</dt>
          <dd className="text-slate-600 dark:text-slate-400">{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}

interface SkillBadgesProps {
  skills: JobSkillItem[];
  /** When given, badges become buttons that filter the list by that skill. */
  onSelect?: (slug: string) => void;
  activeSlug?: string;
}

/** Required skills are solid, desirable ones outlined. */
export function SkillBadges({ skills, onSelect, activeSlug }: SkillBadgesProps) {
  if (skills.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Skills">
      {skills.map((skill) => {
        const className = cn(
          'inline-block rounded px-2 py-0.5 text-xs font-medium',
          skill.required
            ? 'bg-slate-200 text-ink dark:bg-night-line dark:text-slate-100'
            : 'text-slate-600 ring-1 ring-slate-300 ring-inset dark:text-slate-300 dark:ring-night-line',
          activeSlug === skill.slug && 'bg-ink text-white ring-0 dark:bg-white dark:text-ink',
        );
        const title = skill.required ? skill.name : `${skill.name} (deseable)`;
        return (
          <li key={skill.slug}>
            {onSelect ? (
              <button
                type="button"
                className={cn(className, 'hover:underline')}
                title={`Ver ofertas que piden ${skill.name}`}
                onClick={() => onSelect(skill.slug)}
              >
                {title}
              </button>
            ) : (
              <span className={className}>{title}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
