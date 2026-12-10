import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  EMBEDDING_PROVIDER,
  type EmbeddingProvider,
  LLM_PROVIDER,
  type LlmProvider,
} from '../../src/ai/ai.types';
import { AppModule } from '../../src/app.module';
import { TTL_CACHE_OPTIONS, type TtlCacheOptions } from '../../src/common/ttl-cache.interceptor';
import { PrismaService } from '../../src/prisma/prisma.service';

export interface TestApp {
  app: INestApplication;
  prisma: PrismaService;
}

export interface TestAppOptions {
  /** Turns the /stats cache off, for tests that compare results before and after a change. */
  disableCache?: boolean;
  /** Replaces the configured LLM (Ollama by default) so tests never call a real model. */
  llm?: LlmProvider;
  /** Replaces the configured embedding provider. */
  embedder?: EmbeddingProvider;
}

const NO_CACHE: TtlCacheOptions = { ttlMs: 0, maxEntries: 1, now: () => Date.now() };

/** Boots the real AppModule (same modules as main.ts) against the dev database. */
export async function createTestApp(
  configure?: (app: INestApplication) => void,
  options: TestAppOptions = {},
): Promise<TestApp> {
  const builder = Test.createTestingModule({ imports: [AppModule] });
  if (options.disableCache) {
    builder.overrideProvider(TTL_CACHE_OPTIONS).useValue(NO_CACHE);
  }
  if (options.llm) builder.overrideProvider(LLM_PROVIDER).useValue(options.llm);
  if (options.embedder) builder.overrideProvider(EMBEDDING_PROVIDER).useValue(options.embedder);
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configure?.(app);
  await app.init();
  return { app, prisma: app.get(PrismaService) };
}
