import { Controller, Get, Query, UseInterceptors } from '@nestjs/common';
import {
  CompaniesQuery,
  TopSkillsQuery,
  TrendsQuery,
  type ByCityResponse,
  type CompaniesResponse,
  type SalariesResponse,
  type StatsOverview,
  type TopSkillsResponse,
  type TrendsResponse,
} from '@radar/shared';
import { TtlCacheInterceptor } from '../common/ttl-cache.interceptor';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { StatsService } from './stats.service';

@Controller('stats')
@UseInterceptors(TtlCacheInterceptor)
export class StatsController {
  constructor(private readonly stats: StatsService) {}

  @Get('overview')
  overview(): Promise<StatsOverview> {
    return this.stats.overview();
  }

  @Get('top-skills')
  topSkills(
    @Query(new ZodValidationPipe(TopSkillsQuery)) query: TopSkillsQuery,
  ): Promise<TopSkillsResponse> {
    return this.stats.topSkills(query);
  }

  @Get('trends')
  trends(@Query(new ZodValidationPipe(TrendsQuery)) query: TrendsQuery): Promise<TrendsResponse> {
    return this.stats.trends(query);
  }

  @Get('by-city')
  byCity(): Promise<ByCityResponse> {
    return this.stats.byCity();
  }

  @Get('salaries')
  salaries(): Promise<SalariesResponse> {
    return this.stats.salaries();
  }

  @Get('companies')
  companies(
    @Query(new ZodValidationPipe(CompaniesQuery)) query: CompaniesQuery,
  ): Promise<CompaniesResponse> {
    return this.stats.companies(query);
  }
}
