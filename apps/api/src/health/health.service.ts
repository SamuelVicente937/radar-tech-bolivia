import { Injectable } from '@nestjs/common';
import { DB_STATUS, HEALTH_STATUS, type HealthResponse } from '@radar/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  async check(): Promise<HealthResponse> {
    const dbUp = await this.pingDatabase();
    return {
      status: dbUp ? HEALTH_STATUS.OK : HEALTH_STATUS.ERROR,
      db: dbUp ? DB_STATUS.UP : DB_STATUS.DOWN,
      timestamp: new Date().toISOString(),
    };
  }

  private async pingDatabase(): Promise<boolean> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
