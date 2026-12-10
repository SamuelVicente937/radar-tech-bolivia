import { Injectable } from '@nestjs/common';
import {
  CITY_TOP_SKILLS,
  MODALITY,
  SALARY_CURRENCY,
  SENIORITY,
  TRENDS_TOP_SKILLS,
  type ByCityResponse,
  type CompaniesQuery,
  type CompaniesResponse,
  type ModalityCounts,
  type SalariesResponse,
  type SalaryCurrency,
  type SkillCategory,
  type SkillCount,
  type StatsFiltersQuery,
  type StatsOverview,
  type TopSkillsQuery,
  type TopSkillsResponse,
  type TrendsQuery,
  type TrendsResponse,
  type WeekPoint,
} from '@radar/shared';
import { buildJobWhere, type JobFilters } from '../jobs/job-filters';
import { PrismaService } from '../prisma/prisma.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const SENIORITY_ORDER: readonly string[] = Object.values(SENIORITY);
const CURRENCIES: readonly string[] = Object.values(SALARY_CURRENCY);

function percent(part: number, total: number): number {
  return total === 0 ? 0 : Math.round((part / total) * 1000) / 10;
}

function roundOrNull(value: number | null): number | null {
  return value === null ? null : Math.round(value);
}

/** Monday 00:00 UTC of the week containing `time`. */
function weekStart(time: number): Date {
  const date = new Date(time);
  const daysSinceMonday = (date.getUTCDay() + 6) % 7;
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - daysSinceMonday),
  );
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Every week in the window, filling weeks without jobs with 0. */
function fillWeeks(weeks: readonly string[], counts: ReadonlyMap<string, number>): WeekPoint[] {
  return weeks.map((week) => ({ weekStart: week, count: counts.get(week) ?? 0 }));
}

@Injectable()
export class StatsService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(query: StatsFiltersQuery): Promise<StatsOverview> {
    const where = buildJobWhere(query);
    const weekAgo = new Date(Date.now() - WEEK_MS);

    const [modalityGroups, jobsLastWeek, totalCompanies] = await Promise.all([
      this.prisma.job.groupBy({ by: ['modality'], where, _count: { _all: true } }),
      this.prisma.job.count({ where: { AND: [where, { publishedAt: { gte: weekAgo } }] } }),
      this.prisma.company.count({ where: { jobs: { some: where } } }),
    ]);

    const modality = Object.fromEntries(
      Object.values(MODALITY).map((value) => [value, 0]),
    ) as ModalityCounts;
    for (const group of modalityGroups) modality[group.modality] = group._count._all;
    const totalJobs = Object.values(modality).reduce((total, count) => total + count, 0);

    return {
      totalJobs,
      totalCompanies,
      remotePercent: percent(modality.REMOTE, totalJobs),
      jobsLastWeek,
      modality,
    };
  }

  async topSkills(query: TopSkillsQuery): Promise<TopSkillsResponse> {
    const { limit, category, ...filters } = query;
    const [totalJobs, skills] = await Promise.all([
      this.prisma.job.count({ where: buildJobWhere(filters) }),
      this.rankSkills(filters, limit, category),
    ]);

    return {
      totalJobs,
      items: skills.map(({ id: _internalId, ...skill }) => ({
        ...skill,
        percent: percent(skill.count, totalJobs),
      })),
    };
  }

  async trends(query: TrendsQuery): Promise<TrendsResponse> {
    const firstWeek = weekStart(Date.now() - (query.weeks - 1) * WEEK_MS);
    const weeks = Array.from({ length: query.weeks }, (_, index) =>
      toIsoDate(new Date(firstWeek.getTime() + index * WEEK_MS)),
    );
    const filters: JobFilters = { city: query.city, seniority: query.seniority, from: firstWeek };

    const [jobs, topSkills] = await Promise.all([
      this.prisma.job.findMany({
        where: buildJobWhere(filters),
        select: { publishedAt: true, skills: { select: { skillId: true } } },
      }),
      this.rankSkills(filters, TRENDS_TOP_SKILLS),
    ]);

    const jobCounts = new Map<string, number>();
    const skillCounts = new Map<string, Map<string, number>>();
    for (const job of jobs) {
      if (!job.publishedAt) continue;
      const week = toIsoDate(weekStart(job.publishedAt.getTime()));
      jobCounts.set(week, (jobCounts.get(week) ?? 0) + 1);
      for (const { skillId } of job.skills) {
        const perWeek = skillCounts.get(skillId) ?? new Map<string, number>();
        perWeek.set(week, (perWeek.get(week) ?? 0) + 1);
        skillCounts.set(skillId, perWeek);
      }
    }

    return {
      jobs: fillWeeks(weeks, jobCounts),
      skills: topSkills.map((skill) => ({
        slug: skill.slug,
        name: skill.name,
        points: fillWeeks(weeks, skillCounts.get(skill.id) ?? new Map()),
      })),
    };
  }

  async byCity(query: StatsFiltersQuery): Promise<ByCityResponse> {
    const jobs = await this.prisma.job.findMany({
      where: buildJobWhere(query),
      select: {
        city: true,
        skills: { select: { skill: { select: { slug: true, name: true, category: true } } } },
      },
    });

    const cities = new Map<string | null, { count: number; skills: Map<string, SkillCount> }>();
    for (const job of jobs) {
      const entry = cities.get(job.city) ?? { count: 0, skills: new Map<string, SkillCount>() };
      entry.count += 1;
      for (const { skill } of job.skills) {
        const current = entry.skills.get(skill.slug) ?? { ...skill, count: 0 };
        current.count += 1;
        entry.skills.set(skill.slug, current);
      }
      cities.set(job.city, entry);
    }

    const items = [...cities.entries()]
      .map(([city, entry]) => ({
        city,
        count: entry.count,
        topSkills: [...entry.skills.values()]
          .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
          .slice(0, CITY_TOP_SKILLS),
      }))
      .sort(
        (a, b) =>
          b.count - a.count ||
          Number(a.city === null) - Number(b.city === null) ||
          (a.city ?? '').localeCompare(b.city ?? ''),
      );

    return { items };
  }

  async salaries(): Promise<SalariesResponse> {
    const groups = await this.prisma.job.groupBy({
      by: ['seniority', 'salaryCurrency'],
      where: {
        ...buildJobWhere({}),
        salaryCurrency: { in: [...CURRENCIES] },
        OR: [{ salaryMin: { not: null } }, { salaryMax: { not: null } }],
      },
      _count: { _all: true },
      _min: { salaryMin: true },
      _max: { salaryMax: true },
      _avg: { salaryMin: true, salaryMax: true },
    });

    const items = groups
      .map((group) => ({
        seniority: group.seniority,
        currency: group.salaryCurrency as SalaryCurrency,
        count: group._count._all,
        min: group._min.salaryMin,
        max: group._max.salaryMax,
        avgMin: roundOrNull(group._avg.salaryMin),
        avgMax: roundOrNull(group._avg.salaryMax),
      }))
      .sort(
        (a, b) =>
          SENIORITY_ORDER.indexOf(a.seniority) - SENIORITY_ORDER.indexOf(b.seniority) ||
          a.currency.localeCompare(b.currency),
      );

    return { items };
  }

  async companies(query: CompaniesQuery): Promise<CompaniesResponse> {
    const { limit, ...filters } = query;
    const groups = await this.prisma.job.groupBy({
      by: ['companyId'],
      where: { AND: [buildJobWhere(filters), { companyId: { not: null } }] },
      _count: { _all: true },
    });

    const ids = groups.flatMap((group) => (group.companyId ? [group.companyId] : []));
    const companies = await this.prisma.company.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    const names = new Map(companies.map((company) => [company.id, company.name]));

    // Rank every company before the limit, so ties at the cut are broken by name.
    const items = groups
      .flatMap((group) => {
        const name = group.companyId ? names.get(group.companyId) : undefined;
        return name ? [{ name, count: group._count._all }] : [];
      })
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, limit);

    return { items };
  }

  /**
   * Skills ranked by how many matching (non-duplicate) jobs ask for them, ties broken by name.
   * Every group is ranked before the limit applies, so ties at the cut are resolved by name
   * too; the skill catalog is small enough for that.
   */
  private async rankSkills(
    filters: JobFilters,
    limit: number,
    category?: SkillCategory,
  ): Promise<Array<SkillCount & { id: string }>> {
    const groups = await this.prisma.jobSkill.groupBy({
      by: ['skillId'],
      where: { job: buildJobWhere(filters), ...(category ? { skill: { category } } : {}) },
      _count: { skillId: true },
    });
    if (groups.length === 0) return [];

    const skills = await this.prisma.skill.findMany({
      where: { id: { in: groups.map((group) => group.skillId) } },
      select: { id: true, slug: true, name: true, category: true },
    });
    const byId = new Map(skills.map((skill) => [skill.id, skill]));

    return groups
      .flatMap((group) => {
        const skill = byId.get(group.skillId);
        return skill ? [{ ...skill, count: group._count.skillId }] : [];
      })
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, limit);
  }
}
