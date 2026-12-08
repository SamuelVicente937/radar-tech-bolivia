import type { Modality, Seniority } from '@radar/shared';
import type { Prisma } from '../generated/prisma/client';

export interface JobFilters {
  q?: string;
  skill?: string;
  city?: string;
  seniority?: Seniority;
  modality?: Modality;
  internship?: boolean;
  /** Inclusive lower bound on `publishedAt`. */
  from?: Date;
  /** Exclusive upper bound on `publishedAt`. */
  to?: Date;
}

/**
 * Builds the Prisma filter shared by job listings and stats.
 * Semantic duplicates (`duplicateOfId` set) are always excluded.
 */
export function buildJobWhere(filters: JobFilters): Prisma.JobWhereInput {
  const where: Prisma.JobWhereInput = { duplicateOfId: null };

  if (filters.city) where.city = { equals: filters.city, mode: 'insensitive' };
  if (filters.seniority) where.seniority = filters.seniority;
  if (filters.modality) where.modality = filters.modality;
  if (filters.internship !== undefined) where.isInternship = filters.internship;
  if (filters.from || filters.to) where.publishedAt = { gte: filters.from, lt: filters.to };
  if (filters.skill) where.skills = { some: { skill: { slug: filters.skill } } };
  if (filters.q) {
    const contains = { contains: filters.q, mode: 'insensitive' } as const;
    where.OR = [{ title: contains }, { summary: contains }, { company: { name: contains } }];
  }

  return where;
}
