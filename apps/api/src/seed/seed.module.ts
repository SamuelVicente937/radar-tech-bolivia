import { Module } from '@nestjs/common';
import { ConfigModule } from '../config/config.module';
import { PrismaModule } from '../prisma/prisma.module';
import { SkillsModule } from '../skills/skills.module';
import { SeedService } from './seed.service';

/** Root module of the `seed` and `seed:export` CLIs: database + skills catalog, no LLM. */
@Module({
  imports: [ConfigModule, PrismaModule, SkillsModule],
  providers: [SeedService],
})
export class SeedModule {}
