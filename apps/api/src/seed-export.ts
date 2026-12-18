import 'reflect-metadata';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { z } from 'zod';
import { formatSeedFile, parseSeedArgs } from './seed/seed-cli';
import { SeedModule } from './seed/seed.module';
import { SeedService } from './seed/seed.service';

/** `bun run seed:export`: writes the processed jobs of one source to the seed file. */
async function main(): Promise<void> {
  const args = parseSeedArgs(process.argv.slice(2));
  const app = await NestFactory.createApplicationContext(SeedModule, {
    logger: ['warn', 'error'],
  });
  try {
    const file = await app.get(SeedService).exportJobs(args.source);
    if (file.jobs.length === 0) throw new Error(`No processed jobs for source "${args.source}"`);
    await mkdir(dirname(args.file), { recursive: true });
    await writeFile(args.file, formatSeedFile(file));
    Logger.log({ source: args.source, jobs: file.jobs.length, file: args.file }, 'SeedExport');
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof z.ZodError ? z.prettifyError(error) : error;
  Logger.error(message, 'SeedExport');
  process.exit(1);
});
