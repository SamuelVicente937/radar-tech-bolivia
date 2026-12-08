import { Global, Module } from '@nestjs/common';
import { type Logger, pino } from 'pino';
import { AppConfig } from '../config/app-config';

export const LOGGER = Symbol('LOGGER');
export type { Logger };

/** Structured JSON logs (pino). Services take a child logger with their component name. */
@Global()
@Module({
  providers: [
    {
      provide: LOGGER,
      inject: [AppConfig],
      useFactory: (config: AppConfig): Logger => pino({ level: config.logLevel }),
    },
  ],
  exports: [LOGGER],
})
export class LoggerModule {}
