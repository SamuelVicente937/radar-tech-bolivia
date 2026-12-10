import { HttpException, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import {
  type CvSkill,
  MATCH_RESULTS_LIMIT,
  type MatchItem,
  type MatchResponse,
  TOP_MISSING_SKILLS_LIMIT,
} from '@radar/shared';
import {
  EMBEDDING_PROVIDER,
  type EmbeddingProvider,
  LLM_PROVIDER,
  type LlmProvider,
} from '../ai/ai.types';
import { JOB_LIST_SELECT, toJobListItem } from '../jobs/job-mapper';
import { type Logger, LOGGER } from '../logger/logger.module';
import { PrismaService } from '../prisma/prisma.service';
import { SkillCatalog } from '../skills/skill-catalog';
import { scoreJob, topMissingSkills } from './match-scoring';

/** About 3000 tokens: enough for a CV, bounded so one request cannot monopolize the LLM. */
export const CV_LLM_MAX_CHARS = 12_000;

export const CV_SOURCE = { PDF: 'pdf', TEXT: 'text' } as const;
export type CvSource = (typeof CV_SOURCE)[keyof typeof CV_SOURCE];

interface NearestRow {
  id: string;
  similarity: number;
}

interface CvProfile {
  skills: CvSkill[];
  embedding: number[];
}

const toVectorLiteral = (vector: number[]): string => `[${vector.join(',')}]`;

/**
 * Spec §8.1: CV text → LLM skills (normalized with the catalog) + embedding → the 20 nearest
 * jobs, scored and ranked. The CV is processed in memory and never stored or logged.
 */
@Injectable()
export class MatchService {
  private readonly logger: Logger;

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: SkillCatalog,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
    @Inject(EMBEDDING_PROVIDER) private readonly embedder: EmbeddingProvider,
    @Inject(LOGGER) logger: Logger,
  ) {
    this.logger = logger.child({ component: 'match' });
  }

  async match(cvText: string, source: CvSource): Promise<MatchResponse> {
    const startedAt = performance.now();
    const profile = await this.analyze(cvText.slice(0, CV_LLM_MAX_CHARS));
    const cvSlugs = new Set(profile.skills.map((skill) => skill.slug));

    const nearest = await this.nearestJobs(profile.embedding);
    const rows = await this.prisma.job.findMany({
      where: { id: { in: nearest.map((row) => row.id) } },
      select: JOB_LIST_SELECT,
    });
    const byId = new Map(rows.map((row) => [row.id, toJobListItem(row)]));

    const scored = nearest.flatMap(({ id, similarity }) => {
      const job = byId.get(id);
      return job ? [{ job, similarity, result: scoreJob(similarity, job.skills, cvSlugs) }] : [];
    });
    scored.sort(
      (a, b) =>
        b.result.score - a.result.score ||
        b.similarity - a.similarity ||
        a.job.id.localeCompare(b.job.id),
    );

    const items: MatchItem[] = scored.map(({ job, similarity, result }) => ({
      ...job,
      score: result.score,
      similarity,
      skillCoverage: result.skillCoverage,
      matchedSkills: result.matchedSkills,
      missingSkills: result.missingSkills,
    }));

    this.logger.info(
      {
        source,
        durationMs: Math.round(performance.now() - startedAt),
        cvSkills: profile.skills.length,
        results: items.length,
      },
      'cv matched',
    );
    return {
      cvSkills: profile.skills,
      items,
      topMissingSkills: topMissingSkills(
        scored.map(({ result }) => result),
        TOP_MISSING_SKILLS_LIMIT,
      ),
    };
  }

  /** LLM extraction + embedding. AI failures become a 503 without leaking provider details. */
  private async analyze(cvText: string): Promise<CvProfile> {
    try {
      const cv = await this.llm.extractCv(cvText);
      const skills = this.toCatalogSkills(cv.skills);
      // Same shape as the job embeddings (title, summary, skills) so the vectors are comparable.
      const embedding = await this.embedder.embed(
        [cv.role, cv.summary, `Skills: ${skills.map((s) => s.name).join(', ')}`].join('\n'),
      );
      return { skills, embedding };
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error(
        { err: error instanceof Error ? error.message : String(error) },
        'cv analysis failed',
      );
      throw new ServiceUnavailableException(
        'The AI service could not analyze the CV. Try again in a few minutes.',
      );
    }
  }

  /** Catalog skills named in the CV, one per slug, sorted by name. Unknown names are dropped. */
  private toCatalogSkills(names: readonly string[]): CvSkill[] {
    const slugs = new Set(names.flatMap((name) => this.catalog.resolve(name) ?? []));
    return [...slugs]
      .flatMap((slug) => {
        const entry = this.catalog.get(slug);
        return entry ? [{ slug, name: entry.name, category: entry.category }] : [];
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Nearest non-duplicate jobs by cosine distance (pgvector `<=>`). */
  private nearestJobs(embedding: number[]): Promise<NearestRow[]> {
    const vector = toVectorLiteral(embedding);
    return this.prisma.$queryRaw<NearestRow[]>`
      SELECT id, (1 - (embedding <=> ${vector}::vector))::float8 AS similarity
      FROM "Job"
      WHERE embedding IS NOT NULL AND "duplicateOfId" IS NULL
      ORDER BY embedding <=> ${vector}::vector
      LIMIT ${MATCH_RESULTS_LIMIT}`;
  }
}
