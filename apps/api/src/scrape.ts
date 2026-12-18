import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { z } from 'zod';
import { parseScrapeArgs } from './scrape/scrape-args';
import { ScrapeModule } from './scrape/scrape.module';
import { ScrapeService } from './scrape/scrape.service';

async function main(): Promise<void> {
  const args = parseScrapeArgs(process.argv.slice(2));
  const app = await NestFactory.createApplicationContext(ScrapeModule, {
    logger: ['log', 'warn', 'error'],
  });
  try {
    await app
      .get(ScrapeService)
      .run(args.source, { maxPages: args.maxPages, since: args.since }, args.file);
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof z.ZodError ? z.prettifyError(error) : error;
  Logger.error(message, 'Scrape');
  process.exit(1);
});
