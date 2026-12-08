import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiNotFoundResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  JobDetail,
  JobsPage,
  JobsQuery,
  SimilarJobsResponse,
  SIMILAR_JOBS_LIMIT,
} from '@radar/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ApiZodQuery, ApiZodResponse } from '../docs/zod-openapi';
import { JobsService } from './jobs.service';

// Type-only names for @Query params: decorator metadata must reference a type, never the
// same-named Zod schema value (Swagger would read the schema object as the param class).
type JobsQueryParams = JobsQuery;

@ApiTags('jobs')
@Controller('jobs')
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  @Get()
  @ApiOperation({ summary: 'Paginated job list, newest first (duplicates excluded)' })
  @ApiZodQuery(JobsQuery)
  @ApiZodResponse(JobsPage)
  @ApiBadRequestResponse({ description: 'Invalid query parameters' })
  list(@Query(new ZodValidationPipe(JobsQuery)) query: JobsQueryParams): Promise<JobsPage> {
    return this.jobs.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Job detail' })
  @ApiZodResponse(JobDetail)
  @ApiNotFoundResponse({ description: 'Job not found' })
  detail(@Param('id') id: string): Promise<JobDetail> {
    return this.jobs.detail(id);
  }

  @Get(':id/similar')
  @ApiOperation({ summary: `Top ${SIMILAR_JOBS_LIMIT} most similar jobs by embedding (pgvector)` })
  @ApiZodResponse(SimilarJobsResponse)
  @ApiNotFoundResponse({ description: 'Job not found' })
  similar(@Param('id') id: string): Promise<SimilarJobsResponse> {
    return this.jobs.similar(id);
  }
}
