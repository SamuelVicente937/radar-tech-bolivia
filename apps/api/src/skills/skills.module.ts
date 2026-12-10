import { Module } from '@nestjs/common';
import { SkillCatalogModule } from './skill-catalog.module';
import { SkillsService } from './skills.service';

@Module({
  imports: [SkillCatalogModule],
  providers: [SkillsService],
  exports: [SkillsService, SkillCatalogModule],
})
export class SkillsModule {}
