import 'reflect-metadata';
import { readFile } from 'node:fs/promises';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { z } from 'zod';
import { parseSeedArgs } from './seed/seed-cli';
import { SeedModule } from './seed/seed.module';
import { SeedService } from './seed/seed.service';

/** `bun run seed`: loads data/seed/jobs.seed.json (already processed, no LLM needed). */
async function main(): Promise<void> {
  const args = parseSeedArgs(process.argv.slice(2));
  const content = JSON.parse(await readFile(args.file, 'utf8')) as unknown;
  const app = await NestFactory.createApplicationContext(SeedModule, {
    logger: ['log', 'warn', 'error'],
  });
  try {
    const startedAt = performance.now();
    const summary = await app.get(SeedService).importJobs(content);
    Logger.log({ ...summary, durationMs: Math.round(performance.now() - startedAt) }, 'Seed');
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof z.ZodError ? z.prettifyError(error) : error;
  Logger.error(message, 'Seed');
  process.exit(1);
});
