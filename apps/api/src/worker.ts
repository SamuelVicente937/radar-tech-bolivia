import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './processing/processing-app.modules';

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    logger: ['warn', 'error'],
  });
  app.enableShutdownHooks();
}

main().catch((error: unknown) => {
  Logger.error(error, 'Worker');
  process.exit(1);
});
