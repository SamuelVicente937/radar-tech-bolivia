import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { SkillCatalogModule } from '../skills/skill-catalog.module';
import { MatchController } from './match.controller';
import { MatchService } from './match.service';

@Module({
  imports: [AiModule, SkillCatalogModule],
  controllers: [MatchController],
  providers: [MatchService],
})
export class MatchModule {}
