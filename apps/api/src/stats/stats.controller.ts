import { Controller, Get, Query, UseInterceptors } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ByCityResponse,
  CompaniesQuery,
  CompaniesResponse,
  SalariesResponse,
  StatsFiltersQuery,
  StatsOverview,
  TopSkillsQuery,
  TopSkillsResponse,
  TrendsQuery,
  TrendsResponse,
} from '@radar/shared';
import { TtlCacheInterceptor } from '../common/ttl-cache.interceptor';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ApiZodQuery, ApiZodResponse } from '../docs/zod-openapi';
import { StatsService } from './stats.service';

// Type-only names for @Query params: decorator metadata must reference a type, never the
// same-named Zod schema value (Swagger would read the schema object as the param class).
type TopSkillsQueryParams = TopSkillsQuery;
type TrendsQueryParams = TrendsQuery;
type CompaniesQueryParams = CompaniesQuery;
type StatsFiltersQueryParams = StatsFiltersQuery;

@ApiTags('stats')
@Controller('stats')
@UseInterceptors(TtlCacheInterceptor)
export class StatsController {
  constructor(private readonly stats: StatsService) {}

  @Get('overview')
  @ApiOperation({
    summary: 'Total jobs and companies, jobs per modality and jobs of the last 7 days',
  })
  @ApiZodQuery(StatsFiltersQuery)
  @ApiZodResponse(StatsOverview)
  @ApiBadRequestResponse({ description: 'Invalid query parameters' })
  overview(
    @Query(new ZodValidationPipe(StatsFiltersQuery)) query: StatsFiltersQueryParams,
  ): Promise<StatsOverview> {
    return this.stats.overview(query);
  }

  @Get('top-skills')
  @ApiOperation({ summary: 'Skill ranking by number of jobs that ask for them' })
  @ApiZodQuery(TopSkillsQuery)
  @ApiZodResponse(TopSkillsResponse)
  @ApiBadRequestResponse({ description: 'Invalid query parameters' })
  topSkills(
    @Query(new ZodValidationPipe(TopSkillsQuery)) query: TopSkillsQueryParams,
  ): Promise<TopSkillsResponse> {
    return this.stats.topSkills(query);
  }

  @Get('trends')
  @ApiOperation({ summary: 'Weekly series of jobs and of the top 5 skills' })
  @ApiZodQuery(TrendsQuery)
  @ApiZodResponse(TrendsResponse)
  @ApiBadRequestResponse({ description: 'Invalid query parameters' })
  trends(
    @Query(new ZodValidationPipe(TrendsQuery)) query: TrendsQueryParams,
  ): Promise<TrendsResponse> {
    return this.stats.trends(query);
  }

  @Get('by-city')
  @ApiOperation({ summary: 'Jobs per city with the top skills of each one' })
  @ApiZodQuery(StatsFiltersQuery)
  @ApiZodResponse(ByCityResponse)
  @ApiBadRequestResponse({ description: 'Invalid query parameters' })
  byCity(
    @Query(new ZodValidationPipe(StatsFiltersQuery)) query: StatsFiltersQueryParams,
  ): Promise<ByCityResponse> {
    return this.stats.byCity(query);
  }

  @Get('salaries')
  @ApiOperation({ summary: 'Salary ranges per seniority and currency (jobs with salary only)' })
  @ApiZodResponse(SalariesResponse)
  salaries(): Promise<SalariesResponse> {
    return this.stats.salaries();
  }

  @Get('companies')
  @ApiOperation({ summary: 'Companies with the most job offers' })
  @ApiZodQuery(CompaniesQuery)
  @ApiZodResponse(CompaniesResponse)
  @ApiBadRequestResponse({ description: 'Invalid query parameters' })
  companies(
    @Query(new ZodValidationPipe(CompaniesQuery)) query: CompaniesQueryParams,
  ): Promise<CompaniesResponse> {
    return this.stats.companies(query);
  }
}
