import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { HEALTH_STATUS, HealthResponse } from '@radar/shared';
import { ApiZodResponse } from '../docs/zod-openapi';
import { HealthService } from './health.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Healthcheck (API and database)' })
  @ApiZodResponse(HealthResponse)
  @ApiServiceUnavailableResponse({ description: 'The database is unreachable' })
  async check(): Promise<HealthResponse> {
    const result = await this.health.check();
    if (result.status !== HEALTH_STATUS.OK) {
      throw new ServiceUnavailableException(result);
    }
    return result;
  }
}
