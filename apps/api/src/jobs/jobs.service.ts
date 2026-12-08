import { Injectable, NotFoundException } from '@nestjs/common';
import {
  SIMILAR_JOBS_LIMIT,
  type JobDetail,
  type JobsPage,
  type JobsQuery,
  type SimilarJobsResponse,
} from '@radar/shared';
import { PrismaService } from '../prisma/prisma.service';
import { buildJobWhere } from './job-filters';
import { JOB_DETAIL_SELECT, JOB_LIST_SELECT, toJobDetail, toJobListItem } from './job-mapper';

interface SimilarRow {
  id: string;
  similarity: number;
}

@Injectable()
export class JobsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: JobsQuery): Promise<JobsPage> {
    const { page, pageSize, ...filters } = query;
    const where = buildJobWhere(filters);

    const [total, rows] = await Promise.all([
      this.prisma.job.count({ where }),
      this.prisma.job.findMany({
        where,
        select: JOB_LIST_SELECT,
        orderBy: [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: rows.map(toJobListItem),
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async detail(id: string): Promise<JobDetail> {
    const row = await this.prisma.job.findUnique({ where: { id }, select: JOB_DETAIL_SELECT });
    if (!row) throw new NotFoundException(`Job "${id}" not found.`);
    return toJobDetail(row);
  }

  /**
   * Nearest jobs by cosine distance on the embedding (pgvector `<=>`), excluding the job
   * itself, semantic duplicates and the job this one duplicates.
   */
  async similar(id: string): Promise<SimilarJobsResponse> {
    const exists = await this.prisma.job.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException(`Job "${id}" not found.`);

    const nearest = await this.prisma.$queryRaw<SimilarRow[]>`
      SELECT j.id, (1 - (j.embedding <=> t.embedding))::float8 AS similarity
      FROM "Job" j
      CROSS JOIN (SELECT embedding, "duplicateOfId" FROM "Job" WHERE id = ${id}) t
      WHERE t.embedding IS NOT NULL
        AND j.embedding IS NOT NULL
        AND j.id <> ${id}
        AND j.id IS DISTINCT FROM t."duplicateOfId"
        AND j."duplicateOfId" IS NULL
      ORDER BY j.embedding <=> t.embedding
      LIMIT ${SIMILAR_JOBS_LIMIT}`;
    if (nearest.length === 0) return { items: [] };

    const rows = await this.prisma.job.findMany({
      where: { id: { in: nearest.map((row) => row.id) } },
      select: JOB_LIST_SELECT,
    });
    const byId = new Map(rows.map((row) => [row.id, row]));

    return {
      items: nearest.flatMap(({ id: jobId, similarity }) => {
        const row = byId.get(jobId);
        return row ? [{ ...toJobListItem(row), similarity }] : [];
      }),
    };
  }
}
