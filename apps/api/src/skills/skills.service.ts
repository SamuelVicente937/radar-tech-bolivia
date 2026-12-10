import { Injectable, type OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SkillCatalog } from './skill-catalog';

/** Keeps the Skill table in sync with the skills catalog (data/skills-catalog.json). */
@Injectable()
export class SkillsService implements OnModuleInit {
  private idBySlug = new Map<string, string>();

  constructor(
    private readonly prisma: PrismaService,
    readonly catalog: SkillCatalog,
  ) {}

  async onModuleInit(): Promise<void> {
    const rows = await this.prisma.$transaction(
      this.catalog.entries.map((entry) =>
        this.prisma.skill.upsert({
          where: { slug: entry.slug },
          create: entry,
          update: { name: entry.name, category: entry.category, aliases: entry.aliases },
          select: { id: true, slug: true },
        }),
      ),
    );
    this.idBySlug = new Map(rows.map((row) => [row.slug, row.id]));
  }

  skillId(slug: string): string {
    const id = this.idBySlug.get(slug);
    if (!id)
      throw new Error(`Skill "${slug}" is not in the database; was SkillsService initialized?`);
    return id;
  }
}
