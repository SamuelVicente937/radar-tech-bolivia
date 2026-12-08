import { randomUUID } from 'node:crypto';
import type { Modality, Seniority } from '@radar/shared';
import type { PrismaService } from '../../src/prisma/prisma.service';

const EMBEDDING_DIMENSIONS = 1024;

export interface TestJobSkill {
  skillId: string;
  required?: boolean;
}

export interface TestJobInput {
  title?: string;
  company?: string | null;
  city?: string | null;
  seniority?: Seniority;
  modality?: Modality;
  isInternship?: boolean;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
  summary?: string | null;
  publishedAt?: Date | null;
  duplicateOfId?: string | null;
  skills?: TestJobSkill[];
  embedding?: number[];
}

/** A vector pointing mostly along `axis`, tilted towards `towards` by `tilt`. */
export function embeddingVector(axis: number, towards = axis, tilt = 0): number[] {
  const vector = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  vector[axis] = 1;
  vector[towards] = (vector[towards] ?? 0) + tilt;
  return vector;
}

/**
 * Creates rows tagged with a unique id so e2e tests never collide with dev data
 * or with each other, and removes exactly those rows afterwards.
 */
export class TestData {
  readonly tag = randomUUID();
  private readonly jobIds: string[] = [];
  private readonly rawJobIds: string[] = [];
  private readonly companyIds = new Set<string>();
  private readonly skillIds: string[] = [];

  constructor(private readonly prisma: PrismaService) {}

  /** A city name unique to this test run, for isolating filters. */
  city(label: string): string {
    return `${label} ${this.tag}`;
  }

  async skill(name: string, category = 'backend'): Promise<string> {
    const skill = await this.prisma.skill.create({
      data: { slug: `test-${name.toLowerCase()}-${this.tag}`, name, category, aliases: [] },
      select: { id: true },
    });
    this.skillIds.push(skill.id);
    return skill.id;
  }

  skillSlug(name: string): string {
    return `test-${name.toLowerCase()}-${this.tag}`;
  }

  async job(input: TestJobInput = {}): Promise<string> {
    const externalId = randomUUID();
    const raw = await this.prisma.rawJob.create({
      data: {
        source: `test-${this.tag}`,
        externalId,
        url: `https://example.test/jobs/${externalId}`,
        payload: {},
        contentHash: externalId,
        status: 'DONE',
        fetchedAt: new Date(),
      },
      select: { id: true },
    });
    this.rawJobIds.push(raw.id);

    const companyName = input.company === undefined ? `TestCo ${this.tag}` : input.company;
    const company = companyName
      ? await this.prisma.company.upsert({
          where: { name: companyName },
          create: { name: companyName },
          update: {},
          select: { id: true },
        })
      : null;
    if (company) this.companyIds.add(company.id);

    const job = await this.prisma.job.create({
      data: {
        rawJobId: raw.id,
        title: input.title ?? 'Test job',
        companyId: company?.id ?? null,
        city: input.city === undefined ? null : input.city,
        seniority: input.seniority ?? 'UNKNOWN',
        modality: input.modality ?? 'UNKNOWN',
        isInternship: input.isInternship ?? false,
        salaryMin: input.salaryMin ?? null,
        salaryMax: input.salaryMax ?? null,
        salaryCurrency: input.salaryCurrency ?? null,
        summary: input.summary ?? null,
        url: `https://example.test/jobs/${externalId}`,
        publishedAt: input.publishedAt === undefined ? new Date() : input.publishedAt,
        duplicateOfId: input.duplicateOfId ?? null,
        skills: {
          create: (input.skills ?? []).map(({ skillId, required = true }) => ({
            skillId,
            required,
          })),
        },
      },
      select: { id: true },
    });
    this.jobIds.push(job.id);

    if (input.embedding) {
      const literal = `[${input.embedding.join(',')}]`;
      await this.prisma.$executeRaw`
        UPDATE "Job" SET embedding = ${literal}::vector WHERE id = ${job.id}`;
    }
    return job.id;
  }

  async cleanup(): Promise<void> {
    await this.prisma.job.deleteMany({ where: { id: { in: this.jobIds } } });
    await this.prisma.rawJob.deleteMany({ where: { id: { in: this.rawJobIds } } });
    await this.prisma.company.deleteMany({
      where: { id: { in: [...this.companyIds] }, jobs: { none: {} } },
    });
    await this.prisma.skill.deleteMany({ where: { id: { in: this.skillIds } } });
  }
}
