import { Module } from '@nestjs/common';
import { ConfigModule } from '../config/config.module';
import { LoggerModule } from '../logger/logger.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ProcessRunner } from './process-runner';
import { ProcessingModule } from './processing.module';
import { ProcessingWorker } from './processing.worker';

/** Root module of the `process` CLI. */
@Module({
  imports: [ConfigModule, LoggerModule, PrismaModule, ProcessingModule],
  providers: [ProcessRunner],
})
export class ProcessCliModule {}

/** Root module of the worker process (worker.ts). */
@Module({
  imports: [ConfigModule, LoggerModule, PrismaModule, ProcessingModule],
  providers: [ProcessingWorker],
})
export class WorkerModule {}
