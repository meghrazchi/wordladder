import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { LanguageDto, LanguageUpdateItemDto, UpdateLanguagesDto } from './dto/language.dto';

@Injectable()
export class ConfigService {
  constructor(private readonly prisma: PrismaService) {}

  async getLanguages(): Promise<LanguageDto[]> {
    const langs = await (this.prisma as any).languageConfig.findMany({
      orderBy: { code: 'asc' },
    });
    return langs.map((lang) => ({ code: lang.code, label: lang.label, active: lang.active }));
  }

  async updateLanguages(payload: UpdateLanguagesDto): Promise<LanguageDto[]> {
    const codes = payload.languages.map((l: LanguageUpdateItemDto) => l.code);
    await this.prisma.$transaction(
      payload.languages.map((lang: LanguageUpdateItemDto) =>
        (this.prisma as any).languageConfig.upsert({
          where: { code: lang.code },
          update: { active: lang.active },
          create: { code: lang.code, label: lang.code, active: lang.active },
        }),
      ),
    );
    const langs = await (this.prisma as any).languageConfig.findMany({ where: { code: { in: codes } } });
    return langs.map((lang) => ({ code: lang.code, label: lang.label, active: lang.active }));
  }
}
