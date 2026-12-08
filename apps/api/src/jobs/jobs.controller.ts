import { Controller, Get, Param, Query } from '@nestjs/common';
import { JobsQuery, type JobDetail, type JobsPage, type SimilarJobsResponse } from '@radar/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { JobsService } from './jobs.service';

@Controller('jobs')
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  @Get()
  list(@Query(new ZodValidationPipe(JobsQuery)) query: JobsQuery): Promise<JobsPage> {
    return this.jobs.list(query);
  }

  @Get(':id')
  detail(@Param('id') id: string): Promise<JobDetail> {
    return this.jobs.detail(id);
  }

  @Get(':id/similar')
  similar(@Param('id') id: string): Promise<SimilarJobsResponse> {
    return this.jobs.similar(id);
  }
}
