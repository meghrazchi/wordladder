import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CEFRLevel, Prisma, VocabularyModerationStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

const DEFAULT_EMBEDDING_MODEL = 'text-embedding-3-small';
const DEFAULT_EMBEDDING_API_URL = 'https://api.openai.com/v1/embeddings';
const EMBEDDING_TRANSIENT_MAX_RETRIES = 2;
const EMBEDDING_RETRY_DELAY_MS = 700;
const EMBEDDING_BACKFILL_ADVISORY_LOCK_KEY = 86442041;

export type EmbeddingBackfillFilters = {
  limit?: number;
  languageCode?: string;
  level?: CEFRLevel;
  setId?: string;
};

type SyncEmbeddingOptions = {
  skipIfEmbedded?: boolean;
};

@Injectable()
export class VocabularyEmbeddingService {
  private readonly logger = new Logger(VocabularyEmbeddingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  hasEmbeddingConfig() {
    return Boolean(this.config.get<string>('OPENAI_API_KEY')?.trim());
  }

  async embedText(inputText: string): Promise<number[] | null> {
    const text = inputText.trim();
    if (!text) return null;

    const apiKey = this.config.get<string>('OPENAI_API_KEY')?.trim();
    if (!apiKey) return null;

    const model =
      this.config.get<string>('OPENAI_EMBEDDING_MODEL')?.trim() || DEFAULT_EMBEDDING_MODEL;
    const endpoint =
      this.config.get<string>('OPENAI_EMBEDDING_API_URL')?.trim() || DEFAULT_EMBEDDING_API_URL;

    let response: Response | null = null;
    let retryCount = 0;

    for (let attempt = 0; attempt < 6; attempt += 1) {
      try {
        response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            input: text,
          }),
        });
      } catch (error) {
        if (retryCount < EMBEDDING_TRANSIENT_MAX_RETRIES) {
          retryCount += 1;
          await this.sleep(EMBEDDING_RETRY_DELAY_MS * retryCount);
          continue;
        }
        this.logger.warn(`Embedding request failed: ${this.formatError(error)}`);
        return null;
      }

      if (response.ok) break;

      if (response.status >= 500 && retryCount < EMBEDDING_TRANSIENT_MAX_RETRIES) {
        retryCount += 1;
        await this.sleep(EMBEDDING_RETRY_DELAY_MS * retryCount);
        continue;
      }

      const details = await response.text();
      this.logger.warn(
        `Embedding request failed with ${response.status}: ${details.slice(0, 240)}`,
      );
      return null;
    }

    if (!response?.ok) {
      return null;
    }

    const payload = (await response.json()) as any;
    const embedding = this.extractEmbedding(payload);
    if (!embedding?.length) {
      this.logger.warn('Embedding payload returned no vector');
      return null;
    }

    return embedding;
  }

  async syncVocabularyEmbedding(
    vocabularyId: string,
    options: SyncEmbeddingOptions = {},
  ): Promise<boolean> {
    if (options.skipIfEmbedded) {
      const hasEmbedding = await this.hasEmbedding(vocabularyId);
      if (hasEmbedding) return false;
    }

    const vocabulary = await this.prisma.vocabulary.findUnique({
      where: { id: vocabularyId },
      select: {
        id: true,
        languageCode: true,
        word: true,
        lemma: true,
        pos: true,
        level: true,
        example: true,
        notes: true,
        moderationStatus: true,
        translations: {
          orderBy: { updatedAt: 'desc' },
          take: 3,
          select: {
            languageCode: true,
            definition: true,
            example: true,
          },
        },
      },
    });

    if (!vocabulary) return false;
    if (vocabulary.moderationStatus !== VocabularyModerationStatus.APPROVED) return false;

    const sourceText = this.composeEmbeddingText(vocabulary);
    const embedding = await this.embedText(sourceText);
    if (!embedding) return false;

    const vectorLiteral = this.toVectorLiteral(embedding);
    try {
      await this.prisma.$executeRaw(
        Prisma.sql`UPDATE "Vocabulary"
          SET "embedding" = ${vectorLiteral}::vector,
              "updatedAt" = CURRENT_TIMESTAMP
          WHERE id = ${vocabularyId}::uuid`,
      );
      return true;
    } catch (error) {
      this.logger.warn(
        `Failed to persist embedding for vocabulary ${vocabularyId}: ${this.formatError(error)}`,
      );
      return false;
    }
  }

  async backfillMissingEmbeddings(filters: EmbeddingBackfillFilters = {}) {
    const lockResult = await this.prisma.$queryRaw<{ locked: boolean }[]>(
      Prisma.sql`SELECT pg_try_advisory_lock(${EMBEDDING_BACKFILL_ADVISORY_LOCK_KEY}) as locked`,
    );
    const hasLock = Boolean(lockResult[0]?.locked);
    if (!hasLock) {
      throw new BadRequestException('Embedding backfill is already running. Please wait and retry.');
    }

    const batchSize = Math.max(1, Math.min(500, filters.limit ?? 200));
    try {
      const whereParts: Prisma.Sql[] = [
        Prisma.sql`v."moderationStatus" = ${VocabularyModerationStatus.APPROVED}::"VocabularyModerationStatus"`,
        Prisma.sql`v."embedding" IS NULL`,
      ];

      if (filters.languageCode) {
        whereParts.push(Prisma.sql`v."languageCode" = ${filters.languageCode}`);
      }
      if (filters.level) {
        whereParts.push(Prisma.sql`v.level = ${filters.level}::"CEFRLevel"`);
      }
      if (filters.setId) {
        whereParts.push(
          Prisma.sql`EXISTS (
            SELECT 1
            FROM "VocabularySetItem" vsi
            WHERE vsi."vocabularyId" = v.id
              AND vsi."setId" = ${filters.setId}::uuid
          )`,
        );
      }

      let whereSql = whereParts[0];
      for (let index = 1; index < whereParts.length; index += 1) {
        whereSql = Prisma.sql`${whereSql} AND ${whereParts[index]}`;
      }

      const candidates = await this.prisma.$queryRaw<{ id: string }[]>(
        Prisma.sql`SELECT v.id
          FROM "Vocabulary" v
          WHERE ${whereSql}
          ORDER BY v.rank ASC
          LIMIT ${batchSize}`,
      );

      let updated = 0;
      for (const row of candidates) {
        const ok = await this.syncVocabularyEmbedding(row.id, { skipIfEmbedded: true });
        if (ok) updated += 1;
      }

      return {
        requested: batchSize,
        scanned: candidates.length,
        updated,
        skipped: Math.max(0, candidates.length - updated),
        filters: {
          languageCode: filters.languageCode ?? null,
          level: filters.level ?? null,
          setId: filters.setId ?? null,
        },
      };
    } finally {
      await this.prisma.$executeRaw(
        Prisma.sql`SELECT pg_advisory_unlock(${EMBEDDING_BACKFILL_ADVISORY_LOCK_KEY})`,
      );
    }
  }

  private composeEmbeddingText(vocabulary: {
    languageCode: string;
    word: string;
    lemma: string;
    pos: string;
    level: string;
    example: string | null;
    notes: string | null;
    translations: Array<{ languageCode: string; definition: string; example: string | null }>;
  }) {
    const translationsText = vocabulary.translations
      .map((item) => `${item.languageCode}:${item.definition}${item.example ? ` (${item.example})` : ''}`)
      .join(' | ');

    return [
      `language:${vocabulary.languageCode}`,
      `word:${vocabulary.word}`,
      `lemma:${vocabulary.lemma}`,
      `pos:${vocabulary.pos}`,
      `level:${vocabulary.level}`,
      vocabulary.example ? `example:${vocabulary.example}` : '',
      vocabulary.notes ? `notes:${vocabulary.notes}` : '',
      translationsText ? `translations:${translationsText}` : '',
    ]
      .filter(Boolean)
      .join('\n')
      .slice(0, 6000);
  }

  private toVectorLiteral(values: number[]) {
    const cleanValues = values
      .filter((value) => Number.isFinite(value))
      .map((value) => Number(value).toFixed(8));
    return `[${cleanValues.join(',')}]`;
  }

  private extractEmbedding(payload: any): number[] | null {
    if (!payload || typeof payload !== 'object') return null;
    if (Array.isArray(payload.data) && payload.data.length > 0) {
      const first = payload.data[0];
      if (Array.isArray(first?.embedding)) {
        return first.embedding.filter((value: unknown) => typeof value === 'number');
      }
    }
    return null;
  }

  private formatError(error: unknown) {
    if (error instanceof Error) return error.message;
    return 'unknown error';
  }

  private async sleep(ms: number) {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

  private async hasEmbedding(vocabularyId: string) {
    const rows = await this.prisma.$queryRaw<{ hasEmbedding: boolean }[]>(
      Prisma.sql`SELECT (v."embedding" IS NOT NULL) as "hasEmbedding"
        FROM "Vocabulary" v
        WHERE v.id = ${vocabularyId}::uuid
        LIMIT 1`,
    );
    return Boolean(rows[0]?.hasEmbedding);
  }
}
