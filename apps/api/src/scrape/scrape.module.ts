import { Module } from '@nestjs/common';
import { ConfigModule } from '../config/config.module';
import { IngestionModule } from '../ingestion/ingestion.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ScrapeService } from './scrape.service';

/** Root module of the scraper CLI: database + queue, no HTTP server. */
@Module({
  imports: [ConfigModule, PrismaModule, IngestionModule],
  providers: [ScrapeService],
})
export class ScrapeModule {}
