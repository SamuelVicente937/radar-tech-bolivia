import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { SkillsModule } from '../skills/skills.module';
import { ProcessingService } from './processing.service';

@Module({
  imports: [AiModule, SkillsModule],
  providers: [ProcessingService],
  exports: [ProcessingService],
})
export class ProcessingModule {}
