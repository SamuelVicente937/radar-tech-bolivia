import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { z } from 'zod';
import { ProcessRunner } from './processing/process-runner';
import { ProcessCliModule } from './processing/processing-app.modules';

const Args = z.array(
  z.enum(['--all'], {
    error: (i) => `Unknown argument "${String(i.input)}". Usage: process [--all]`,
  }),
);

async function main(): Promise<void> {
  const args = Args.parse(process.argv.slice(2));
  const app = await NestFactory.createApplicationContext(ProcessCliModule, {
    logger: ['warn', 'error'],
  });
  try {
    await app.get(ProcessRunner).run({ all: args.includes('--all') });
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof z.ZodError ? z.prettifyError(error) : error;
  Logger.error(message, 'Process');
  process.exit(1);
});
