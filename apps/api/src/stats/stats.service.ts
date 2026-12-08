import { Injectable } from '@nestjs/common';
import {
  CITY_TOP_SKILLS,
  SALARY_CURRENCY,
  SENIORITY,
  TRENDS_TOP_SKILLS,
  type ByCityResponse,
  type CompaniesQuery,
  type CompaniesResponse,
  type CompanyCount,
  type SalariesResponse,
  type SalaryCurrency,
  type SkillCategory,
  type SkillCount,
  type StatsOverview,
  type TopSkillsQuery,
  type TopSkillsResponse,
  type TrendsQuery,
  type TrendsResponse,
  type WeekPoint,
} from '@radar/shared';
import { Prisma } from '../generated/prisma/client';
import { buildJobWhere, type JobFilters } from '../jobs/job-filters';
import { PrismaService } from '../prisma/prisma.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const SENIORITY_ORDER: readonly string[] = Object.values(SENIORITY);
const CURRENCIES: readonly string[] = Object.values(SALARY_CURRENCY);

interface WeekCountRow {
  week: string;
  count: number;
}

interface SkillWeekCountRow extends WeekCountRow {
  skillId: string;
}

interface CitySkillRow {
  city: string | null;
  slug: string;
  name: string;
  category: string;
  count: number;
}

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

/** Every week in the window, filling weeks without rows with 0. */
function fillWeeks(weeks: readonly string[], rows: readonly WeekCountRow[]): WeekPoint[] {
  const counts = new Map(rows.map((row) => [row.week, row.count]));
  return weeks.map((week) => ({ weekStart: week, count: counts.get(week) ?? 0 }));
}

@Injectable()
export class StatsService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(): Promise<StatsOverview> {
    const where = buildJobWhere({});
    const weekAgo = new Date(Date.now() - WEEK_MS);

    const [totalJobs, remoteJobs, jobsLastWeek, totalCompanies] = await Promise.all([
      this.prisma.job.count({ where }),
      this.prisma.job.count({ where: { ...where, modality: 'REMOTE' } }),
      this.prisma.job.count({ where: { ...where, publishedAt: { gte: weekAgo } } }),
      this.prisma.company.count({ where: { jobs: { some: where } } }),
    ]);

    return {
      totalJobs,
      totalCompanies,
      remotePercent: percent(remoteJobs, totalJobs),
      jobsLastWeek,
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

    const [jobRows, topSkills] = await Promise.all([
      this.prisma.$queryRaw<WeekCountRow[]>`
        SELECT to_char(date_trunc('week', "publishedAt"), 'YYYY-MM-DD') AS week,
               count(*)::int AS count
        FROM "Job"
        WHERE "duplicateOfId" IS NULL AND "publishedAt" >= ${firstWeek}
        GROUP BY 1`,
      this.rankSkills({ from: firstWeek }, TRENDS_TOP_SKILLS),
    ]);

    const skillRows =
      topSkills.length === 0
        ? []
        : await this.prisma.$queryRaw<SkillWeekCountRow[]>`
            SELECT js."skillId" AS "skillId",
                   to_char(date_trunc('week', j."publishedAt"), 'YYYY-MM-DD') AS week,
                   count(*)::int AS count
            FROM "JobSkill" js
            JOIN "Job" j ON j.id = js."jobId"
            WHERE j."duplicateOfId" IS NULL
              AND j."publishedAt" >= ${firstWeek}
              AND js."skillId" IN (${Prisma.join(topSkills.map((skill) => skill.id))})
            GROUP BY 1, 2`;

    return {
      jobs: fillWeeks(weeks, jobRows),
      skills: topSkills.map((skill) => ({
        slug: skill.slug,
        name: skill.name,
        points: fillWeeks(
          weeks,
          skillRows.filter((row) => row.skillId === skill.id),
        ),
      })),
    };
  }

  async byCity(): Promise<ByCityResponse> {
    const [cityGroups, skillRows] = await Promise.all([
      this.prisma.job.groupBy({
        by: ['city'],
        where: buildJobWhere({}),
        _count: { _all: true },
      }),
      this.prisma.$queryRaw<CitySkillRow[]>`
        SELECT j.city, s.slug, s.name, s.category, count(*)::int AS count
        FROM "JobSkill" js
        JOIN "Job" j ON j.id = js."jobId"
        JOIN "Skill" s ON s.id = js."skillId"
        WHERE j."duplicateOfId" IS NULL
        GROUP BY j.city, s.slug, s.name, s.category
        ORDER BY count DESC, s.name ASC`,
    ]);

    const items = cityGroups
      .map((group) => ({
        city: group.city,
        count: group._count._all,
        topSkills: skillRows
          .filter((row) => row.city === group.city)
          .slice(0, CITY_TOP_SKILLS)
          .map(({ slug, name, category, count }) => ({ slug, name, category, count })),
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
    // Ties are broken by name inside SQL, so the LIMIT cut is deterministic.
    const items = await this.prisma.$queryRaw<CompanyCount[]>`
      SELECT c.name, count(*)::int AS count
      FROM "Job" j
      JOIN "Company" c ON c.id = j."companyId"
      WHERE j."duplicateOfId" IS NULL
      GROUP BY c.id, c.name
      ORDER BY count DESC, c.name ASC
      LIMIT ${query.limit}`;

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
