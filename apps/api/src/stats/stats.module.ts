import { Module } from '@nestjs/common';
import {
  TTL_CACHE_OPTIONS,
  TtlCacheInterceptor,
  type TtlCacheOptions,
} from '../common/ttl-cache.interceptor';
import { StatsController } from './stats.controller';
import { StatsService } from './stats.service';

export const STATS_CACHE_TTL_MS = 60_000;
const STATS_CACHE_MAX_ENTRIES = 500;

const cacheOptions: TtlCacheOptions = {
  ttlMs: STATS_CACHE_TTL_MS,
  maxEntries: STATS_CACHE_MAX_ENTRIES,
  now: () => Date.now(),
};

@Module({
  controllers: [StatsController],
  providers: [
    StatsService,
    TtlCacheInterceptor,
    { provide: TTL_CACHE_OPTIONS, useValue: cacheOptions },
  ],
})
export class StatsModule {}
