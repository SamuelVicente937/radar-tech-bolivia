import { Module } from '@nestjs/common';
import catalogJson from '../../../../data/skills-catalog.json';
import { SkillCatalog } from './skill-catalog';

/**
 * The parsed skills catalog alone, with no database access: modules that only map skill
 * names (like the CV matcher) import this one, so the API still boots when the DB is down.
 */
@Module({
  providers: [{ provide: SkillCatalog, useFactory: () => SkillCatalog.fromJson(catalogJson) }],
  exports: [SkillCatalog],
})
export class SkillCatalogModule {}
