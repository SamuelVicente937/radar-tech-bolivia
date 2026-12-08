import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { HEALTH_STATUS, type HealthResponse } from '@radar/shared';
import { HealthService } from './health.service';

@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  async check(): Promise<HealthResponse> {
    const result = await this.health.check();
    if (result.status !== HEALTH_STATUS.OK) {
      throw new ServiceUnavailableException(result);
    }
    return result;
  }
}
