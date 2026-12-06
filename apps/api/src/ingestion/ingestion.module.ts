import { Module } from '@nestjs/common';
import { QueueModule } from '../queue/queue.module';
import { IngestionService } from './ingestion.service';

@Module({
  imports: [QueueModule],
  providers: [IngestionService],
  exports: [IngestionService],
})
export class IngestionModule {}
