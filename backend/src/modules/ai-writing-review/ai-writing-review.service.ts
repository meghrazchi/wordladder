import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { RewardsService } from '../rewards/rewards.service';
import { ReviewWritingDto } from './dto/ai-writing-review.dto';

const TOKENS_PER_WRITING_REVIEW = 3;
const OPENAI_MAX_COMPLETION_TOKENS = 1200;
const OPENAI_TRANSIENT_MAX_RETRIES = 2;
const OPENAI_RETRY_DELAY_MS = 700;
const DEFAULT_OPENAI_MODEL = 'gpt-5.2';
const COMPATIBILITY_FALLBACK_MODEL = 'gpt-4o-mini';

type WritingIssueSeverity = 'low' | 'medium' | 'high';

type WritingIssueCategory =
  | 'grammar'
  | 'spelling'
  | 'punctuation'
  | 'word_choice'
  | 'style'
  | 'other';

type RawWritingIssue = {
  start?: unknown;
  end?: unknown;
  original?: unknown;
  replacement?: unknown;
  explanation?: unknown;
  category?: unknown;
  severity?: unknown;
};

type WritingReviewModelOutput = {
  detectedLanguageCode?: unknown;
  correctedText?: unknown;
  feedbackSummary?: unknown;
  score?: unknown;
  issues?: unknown;
};

type NormalizedWritingIssue = {
  id: string;
  start: number;
  end: number;
  original: string;
  replacement: string;
  explanation: string;
  category: WritingIssueCategory;
  severity: WritingIssueSeverity;
};

type NormalizedReview = {
  detectedLanguageCode: string | null;
  correctedText: string;
  feedbackSummary: string;
  score: number;
  issues: NormalizedWritingIssue[];
  model: string;
};

type OpenAiErrorPayload = {
  message?: string;
  type?: string;
  code?: string;
};

type OpenAiContentPart = {
  type?: string;
  text?: string | { value?: string };
  content?: string;
  value?: string;
};

type OpenAiRequestOptions = {
  forceModel?: string;
  allowModelFallback?: boolean;
};

@Injectable()
export class AiWritingReviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rewardsService: RewardsService,
    private readonly config: ConfigService,
  ) {}

  async reviewWriting(dto: ReviewWritingDto) {
    const userId = await this.resolveUserId(dto.userId);
    const sourceText = dto.text.trim();
    const uiLanguageCode = this.normalizeLanguageCode(dto.lang, 'en');

    await this.assertEnoughTokens(userId, TOKENS_PER_WRITING_REVIEW);

    const aiResponse = await this.requestOpenAiReview(
      {
        sourceText,
        uiLanguageCode,
      },
      { allowModelFallback: true },
    );

    const normalized = this.normalizeReviewOutput(
      sourceText,
      uiLanguageCode,
      aiResponse.output,
      aiResponse.model,
    );

    await this.rewardsService.spendTokens(
      userId,
      TOKENS_PER_WRITING_REVIEW,
      'writing_review',
      'AI writing review',
    );

    const reward = await this.rewardsService.recordWritingReviewActivity(
      userId,
      normalized.score,
      normalized.issues.length,
    );

    const created = await this.prisma.aiWritingReview.create({
      data: {
        userId,
        uiLanguageCode,
        detectedLanguageCode: normalized.detectedLanguageCode,
        sourceText,
        correctedText: normalized.correctedText,
        feedbackSummary: normalized.feedbackSummary,
        score: normalized.score,
        issueCount: normalized.issues.length,
        pointsAwarded: reward.pointsAwarded,
        tokenCost: TOKENS_PER_WRITING_REVIEW,
        model: normalized.model,
        requestMeta: {
          sourceLength: sourceText.length,
          uiLanguageCode,
        },
        issuesJson: normalized.issues,
      },
    });

    return {
      review: this.toReviewDto(created),
      issues: normalized.issues,
      wallet: reward.wallet,
      pointsAwarded: reward.pointsAwarded,
    };
  }

  async listHistory(userIdRaw: string, page = 1, limit = 20) {
    const userId = await this.resolveUserId(userIdRaw);
    const resolvedPage = Math.max(1, page);
    const resolvedLimit = Math.min(50, Math.max(1, limit));
    const skip = (resolvedPage - 1) * resolvedLimit;

    const [total, items] = await Promise.all([
      this.prisma.aiWritingReview.count({ where: { userId } }),
      this.prisma.aiWritingReview.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: resolvedLimit,
        select: {
          id: true,
          uiLanguageCode: true,
          detectedLanguageCode: true,
          sourceText: true,
          correctedText: true,
          feedbackSummary: true,
          score: true,
          issueCount: true,
          pointsAwarded: true,
          tokenCost: true,
          model: true,
          createdAt: true,
        },
      }),
    ]);

    return {
      page: resolvedPage,
      limit: resolvedLimit,
      total,
      items: items.map((item) => ({
        ...this.toReviewDto({
          ...item,
          userId,
        }),
        sourcePreview: item.sourceText.slice(0, 180),
      })),
    };
  }

  async getReview(reviewId: string, userIdRaw: string) {
    const userId = await this.resolveUserId(userIdRaw);

    const row = await this.prisma.aiWritingReview.findUnique({
      where: { id: reviewId },
      select: {
        id: true,
        userId: true,
        uiLanguageCode: true,
        detectedLanguageCode: true,
        sourceText: true,
        correctedText: true,
        feedbackSummary: true,
        score: true,
        issueCount: true,
        pointsAwarded: true,
        tokenCost: true,
        model: true,
        issuesJson: true,
        createdAt: true,
      },
    });

    if (!row || row.userId !== userId) {
      throw new NotFoundException('Writing review not found');
    }

    return {
      review: this.toReviewDto(row),
      issues: this.parseIssuesJson(row.issuesJson),
    };
  }

  private parseIssuesJson(value: unknown): NormalizedWritingIssue[] {
    if (!Array.isArray(value)) return [];
    return value
      .map((entry, index) => {
        if (!entry || typeof entry !== 'object') return null;
        const issue = entry as Partial<NormalizedWritingIssue>;
        const start = this.toInteger(issue.start);
        const end = this.toInteger(issue.end);
        if (
          start == null ||
          end == null ||
          start < 0 ||
          end <= start ||
          typeof issue.original !== 'string' ||
          typeof issue.replacement !== 'string' ||
          typeof issue.explanation !== 'string'
        ) {
          return null;
        }

        return {
          id: typeof issue.id === 'string' && issue.id ? issue.id : `issue-${index + 1}`,
          start,
          end,
          original: issue.original,
          replacement: issue.replacement,
          explanation: issue.explanation,
          category: this.normalizeIssueCategory(issue.category),
          severity: this.normalizeIssueSeverity(issue.severity),
        };
      })
      .filter((item): item is NormalizedWritingIssue => Boolean(item));
  }

  private async requestOpenAiReview(
    input: { sourceText: string; uiLanguageCode: string },
    options?: OpenAiRequestOptions,
  ) {
    const apiKey = this.config.get<string>('OPENAI_API_KEY')?.trim();
    if (!apiKey) {
      throw new BadRequestException(
        'AI writing review is not configured. Set OPENAI_API_KEY in backend environment.',
      );
    }

    const configuredModel =
      this.config.get<string>('OPENAI_MODEL')?.trim() || DEFAULT_OPENAI_MODEL;
    const model = options?.forceModel?.trim() || configuredModel;
    const endpoint =
      this.config.get<string>('OPENAI_API_URL')?.trim() ||
      'https://api.openai.com/v1/chat/completions';

    const systemPrompt = [
      'You are an expert writing reviewer for language learners.',
      'Return ONLY valid JSON and no markdown/code fences.',
      `All "feedbackSummary" and issue "explanation" fields must be in "${input.uiLanguageCode}" language.`,
      'Use this exact schema:',
      '{"detectedLanguageCode":"<ISO-639-1>", "score":0-100, "feedbackSummary":"...", "correctedText":"...", "issues":[{"start":0,"end":0,"original":"...","replacement":"...","category":"grammar|spelling|punctuation|word_choice|style|other","severity":"low|medium|high","explanation":"..."}]}',
      'Offsets must refer to the original text, using zero-based indices and end-exclusive ranges.',
      'Preserve the original meaning and only correct what is necessary.',
      'If there are no mistakes, return empty "issues" and set correctedText equal to the original text.',
    ].join(' ');

    const requestBodyBase = {
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: input.sourceText },
      ],
    };

    let useLegacyMaxTokens = false;
    let response: Response | null = null;
    let errorPayloadRaw = '';
    let transientRetries = 0;

    for (let attempt = 0; attempt < 8; attempt += 1) {
      const requestBody: Record<string, unknown> = {
        ...requestBodyBase,
      };
      requestBody[useLegacyMaxTokens ? 'max_tokens' : 'max_completion_tokens'] =
        OPENAI_MAX_COMPLETION_TOKENS;

      try {
        response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(requestBody),
        });
      } catch (error) {
        if (transientRetries < OPENAI_TRANSIENT_MAX_RETRIES) {
          transientRetries += 1;
          await this.sleep(OPENAI_RETRY_DELAY_MS * transientRetries);
          continue;
        }
        throw new ServiceUnavailableException(
          `AI provider is temporarily unavailable. Please try again shortly. (${this.formatThrownError(error)})`,
        );
      }

      if (response.ok) {
        errorPayloadRaw = '';
        break;
      }

      errorPayloadRaw = await response.text();

      if (response.status !== 400) break;

      const unsupportedMaxCompletion =
        /unsupported parameter:\s*'max_completion_tokens'|unknown parameter.*max_completion_tokens/i.test(
          errorPayloadRaw,
        );
      if (unsupportedMaxCompletion && !useLegacyMaxTokens) {
        useLegacyMaxTokens = true;
        continue;
      }

      break;
    }

    if (!response) {
      throw new BadGatewayException('OpenAI request failed: empty response object.');
    }

    if (!response.ok) {
      const parsed = this.extractOpenAiErrorPayload(errorPayloadRaw);
      const providerMessage = parsed.message?.trim();
      const providerType = parsed.type?.trim().toLowerCase();
      const providerCode = parsed.code?.trim().toLowerCase();

      if (response.status === 429) {
        const quotaExceeded =
          providerType === 'insufficient_quota' ||
          providerCode === 'insufficient_quota' ||
          /quota|billing/i.test(providerMessage ?? '');
        if (quotaExceeded) {
          throw new BadRequestException(
            'AI provider quota exceeded. Please add OpenAI credits/billing or update OPENAI_API_KEY.',
          );
        }
        throw new HttpException(
          'AI provider rate limit reached. Please retry in a few seconds.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      if (response.status === 401 || response.status === 403) {
        throw new BadRequestException(
          'OpenAI credentials are invalid or unauthorized. Check OPENAI_API_KEY and project access.',
        );
      }

      if (response.status >= 500) {
        throw new ServiceUnavailableException(
          'AI provider is temporarily unavailable. Please try again shortly.',
        );
      }

      const details = providerMessage || errorPayloadRaw.slice(0, 240);
      throw new BadGatewayException(`OpenAI request failed (${response.status}): ${details}`);
    }

    const payload = (await response.json()) as unknown;
    const text = this.extractAssistantTextFromPayload(payload);
    if (!text) {
      const allowModelFallback = options?.allowModelFallback ?? true;
      if (allowModelFallback) {
        const fallbackModels = [DEFAULT_OPENAI_MODEL, COMPATIBILITY_FALLBACK_MODEL].filter(
          (candidate, index, all) => candidate !== model && all.indexOf(candidate) === index,
        );
        for (const fallbackModel of fallbackModels) {
          try {
            return await this.requestOpenAiReview(input, {
              forceModel: fallbackModel,
              allowModelFallback: false,
            });
          } catch {
            // Try the next fallback model.
          }
        }
      }

      const hint = this.buildPayloadHint(payload);
      throw new BadGatewayException(
        `OpenAI returned no assistant text. Try another model or check response compatibility.${hint ? ` ${hint}` : ''}`,
      );
    }

    const output = this.parseReviewJson(text);
    return { model, output };
  }

  private parseReviewJson(rawText: string): WritingReviewModelOutput {
    const trimmed = rawText.trim();
    const withoutFence = trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const parseCandidate = (value: string) => {
      try {
        return JSON.parse(value) as WritingReviewModelOutput;
      } catch {
        return null;
      }
    };

    const direct = parseCandidate(withoutFence);
    if (direct && typeof direct === 'object') return direct;

    const start = withoutFence.indexOf('{');
    const end = withoutFence.lastIndexOf('}');
    if (start !== -1 && end > start) {
      const sliced = withoutFence.slice(start, end + 1);
      const parsed = parseCandidate(sliced);
      if (parsed && typeof parsed === 'object') return parsed;
    }

    throw new BadGatewayException(
      'AI writing review response was not valid JSON. Please retry with a different model.',
    );
  }

  private normalizeReviewOutput(
    sourceText: string,
    uiLanguageCode: string,
    output: WritingReviewModelOutput,
    model: string,
  ): NormalizedReview {
    const detectedLanguageCode = this.normalizeDetectedLanguageCode(output.detectedLanguageCode);
    const issues = this.normalizeIssues(sourceText, output.issues, uiLanguageCode);
    const correctedFromModel = this.cleanText(output.correctedText);
    const correctedText = correctedFromModel || this.applyCorrections(sourceText, issues);
    const rawScore = this.toInteger(output.score);
    const score = this.clamp(rawScore ?? Math.max(0, 100 - issues.length * 8), 0, 100);
    const feedbackSummary =
      this.cleanText(output.feedbackSummary) || this.buildFallbackSummary(score, issues.length);

    return {
      detectedLanguageCode,
      correctedText,
      feedbackSummary,
      score,
      issues,
      model,
    };
  }

  private normalizeIssues(sourceText: string, issues: unknown, uiLanguageCode: string) {
    if (!Array.isArray(issues)) return [] as NormalizedWritingIssue[];
    const sourceLower = sourceText.toLowerCase();
    const rawCandidates = issues.slice(0, 80) as RawWritingIssue[];
    const mapped = rawCandidates
      .map((issue, index) => {
        const originalRaw = this.cleanText(issue.original);
        const replacementRaw = this.cleanText(issue.replacement);
        let start = this.toInteger(issue.start);
        let end = this.toInteger(issue.end);

        if (
          start == null ||
          end == null ||
          start < 0 ||
          end <= start ||
          end > sourceText.length
        ) {
          if (!originalRaw) return null;
          const found = sourceLower.indexOf(originalRaw.toLowerCase());
          if (found < 0) return null;
          start = found;
          end = found + originalRaw.length;
        }

        if (start == null || end == null || end > sourceText.length || end <= start) {
          return null;
        }

        const original = originalRaw || sourceText.slice(start, end);
        const replacement = replacementRaw ?? original;
        const explanation =
          this.cleanText(issue.explanation) ||
          this.defaultIssueExplanation(uiLanguageCode, original, replacement);

        return {
          id: `issue-${index + 1}`,
          start,
          end,
          original,
          replacement,
          explanation,
          category: this.normalizeIssueCategory(issue.category),
          severity: this.normalizeIssueSeverity(issue.severity),
        } satisfies NormalizedWritingIssue;
      })
      .filter((item): item is NormalizedWritingIssue => Boolean(item))
      .sort((left, right) => left.start - right.start || left.end - right.end);

    const nonOverlapping: NormalizedWritingIssue[] = [];
    let lastEnd = -1;
    for (const issue of mapped) {
      if (issue.start < lastEnd) continue;
      if (issue.end > sourceText.length) continue;
      nonOverlapping.push({
        ...issue,
        id: `issue-${nonOverlapping.length + 1}`,
      });
      lastEnd = issue.end;
    }

    return nonOverlapping;
  }

  private defaultIssueExplanation(
    uiLanguageCode: string,
    original: string,
    replacement: string,
  ) {
    if (uiLanguageCode === 'de') {
      return `"${original}" sollte zu "${replacement}" korrigiert werden.`;
    }
    if (uiLanguageCode === 'fr') {
      return `"${original}" devrait être corrigé en "${replacement}".`;
    }
    if (uiLanguageCode === 'es') {
      return `"${original}" debe corregirse a "${replacement}".`;
    }
    return `"${original}" should be corrected to "${replacement}".`;
  }

  private buildFallbackSummary(score: number, issueCount: number) {
    if (issueCount === 0) {
      return 'Great writing. No major corrections were needed.';
    }
    if (score >= 85) {
      return 'Good writing overall. A few corrections can improve clarity and accuracy.';
    }
    if (score >= 65) {
      return 'Your writing is understandable, but grammar and punctuation need more attention.';
    }
    return 'Focus on basic grammar, spelling, and sentence structure to improve this text.';
  }

  private applyCorrections(sourceText: string, issues: NormalizedWritingIssue[]) {
    if (!issues.length) return sourceText;
    let nextText = sourceText;
    const descending = [...issues].sort((left, right) => right.start - left.start);
    for (const issue of descending) {
      nextText =
        nextText.slice(0, issue.start) + issue.replacement + nextText.slice(issue.end);
    }
    return nextText;
  }

  private normalizeIssueCategory(value: unknown): WritingIssueCategory {
    const normalized = this.cleanText(value)?.toLowerCase().replace(/\s+/g, '_');
    switch (normalized) {
      case 'grammar':
      case 'spelling':
      case 'punctuation':
      case 'word_choice':
      case 'style':
      case 'other':
        return normalized;
      default:
        return 'other';
    }
  }

  private normalizeIssueSeverity(value: unknown): WritingIssueSeverity {
    const normalized = this.cleanText(value)?.toLowerCase();
    if (normalized === 'low' || normalized === 'medium' || normalized === 'high') {
      return normalized;
    }
    return 'medium';
  }

  private normalizeDetectedLanguageCode(value: unknown): string | null {
    const normalized = this.cleanText(value)?.toLowerCase();
    if (!normalized) return null;
    const compact = normalized.replace(/_/g, '-');
    if (!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/.test(compact)) return null;
    return compact.slice(0, 10);
  }

  private async assertEnoughTokens(userId: string, neededTokens: number) {
    const wallet = await this.rewardsService.getWalletByUserId(userId);
    if (wallet.aiTokens < neededTokens) {
      throw new BadRequestException(
        `Not enough AI tokens. Available ${wallet.aiTokens}, required ${neededTokens}.`,
      );
    }
  }

  private normalizeLanguageCode(value: string | undefined, fallback: string) {
    const code = value?.trim().toLowerCase();
    if (!code) return fallback;
    return code.slice(0, 10);
  }

  private extractOpenAiErrorPayload(raw: string): OpenAiErrorPayload {
    try {
      const parsed = JSON.parse(raw) as { error?: OpenAiErrorPayload };
      return parsed.error ?? {};
    } catch {
      return {};
    }
  }

  private extractAssistantTextFromPayload(payload: unknown): string | null {
    if (!payload || typeof payload !== 'object') return null;
    const root = payload as Record<string, unknown>;

    const outputText = this.cleanText(root.output_text);
    if (outputText) return outputText;

    const output = root.output;
    if (Array.isArray(output)) {
      const outputCombined = output
        .map((entry) => this.extractTextFromOutputEntry(entry))
        .filter((value): value is string => Boolean(value))
        .join('\n')
        .trim();
      if (outputCombined) return outputCombined;
    }

    const choices = root.choices;
    if (!Array.isArray(choices) || choices.length === 0) return null;
    const firstChoice = choices[0];
    if (!firstChoice) return null;

    return this.extractTextFromUnknown(firstChoice);
  }

  private extractTextFromContentPart(value: unknown): string | null {
    if (typeof value === 'string') {
      return this.cleanText(value);
    }
    if (!value || typeof value !== 'object') {
      return null;
    }

    const part = value as OpenAiContentPart;
    if (typeof part.text === 'string') {
      const text = this.cleanText(part.text);
      if (text) return text;
    }

    if (part.text && typeof part.text === 'object') {
      const textValue = this.cleanText((part.text as { value?: unknown }).value);
      if (textValue) return textValue;
    }

    return this.cleanText(part.content) || this.cleanText(part.value);
  }

  private extractTextFromOutputEntry(entry: unknown): string | null {
    if (!entry || typeof entry !== 'object') return null;
    const outputEntry = entry as Record<string, unknown>;

    const directText =
      this.cleanText(outputEntry.output_text) ||
      this.cleanText(outputEntry.text) ||
      this.cleanText(outputEntry.content);
    if (directText) return directText;

    const content = outputEntry.content;
    if (Array.isArray(content)) {
      const contentText = content
        .map((part) => this.extractTextFromContentPart(part))
        .filter((value): value is string => Boolean(value))
        .join('\n')
        .trim();
      if (contentText) return contentText;
    }

    return null;
  }

  private extractTextFromUnknown(value: unknown, depth = 0): string | null {
    if (depth > 6) return null;

    if (typeof value === 'string') {
      return this.cleanText(value);
    }

    if (Array.isArray(value)) {
      const combined = value
        .map((item) => this.extractTextFromUnknown(item, depth + 1))
        .filter((item): item is string => Boolean(item))
        .join('\n')
        .trim();
      return combined || null;
    }

    if (!value || typeof value !== 'object') {
      return null;
    }

    const record = value as Record<string, unknown>;

    const prioritizedKeys = ['output_text', 'text', 'content', 'value', 'refusal'];
    for (const key of prioritizedKeys) {
      if (!(key in record)) continue;
      const extracted = this.extractTextFromUnknown(record[key], depth + 1);
      if (extracted) return extracted;
    }

    const skipKeys = new Set([
      'id',
      'object',
      'model',
      'role',
      'finish_reason',
      'index',
      'created',
      'usage',
      'service_tier',
      'system_fingerprint',
      'annotations',
      'type',
    ]);

    for (const [key, fieldValue] of Object.entries(record)) {
      if (skipKeys.has(key)) continue;
      const extracted = this.extractTextFromUnknown(fieldValue, depth + 1);
      if (extracted) return extracted;
    }

    return null;
  }

  private buildPayloadHint(payload: unknown): string {
    if (!payload || typeof payload !== 'object') return '';
    const root = payload as Record<string, unknown>;
    const keys = Object.keys(root).slice(0, 10);
    const choiceCount = Array.isArray(root.choices) ? root.choices.length : 0;
    const outputCount = Array.isArray(root.output) ? root.output.length : 0;
    const firstChoice =
      Array.isArray(root.choices) &&
      root.choices.length > 0 &&
      root.choices[0] &&
      typeof root.choices[0] === 'object'
        ? (root.choices[0] as Record<string, unknown>)
        : null;
    const choiceKeys = firstChoice ? Object.keys(firstChoice).slice(0, 10).join(',') : 'none';
    const messageValue = firstChoice?.message;
    const messageKeys =
      messageValue && typeof messageValue === 'object'
        ? Object.keys(messageValue as Record<string, unknown>).slice(0, 10).join(',')
        : 'none';
    const messageContentType =
      messageValue && typeof messageValue === 'object'
        ? this.describeValueType((messageValue as Record<string, unknown>).content)
        : 'none';
    const keysText = keys.length ? keys.join(',') : 'none';
    return `(response keys: ${keysText}; choices: ${choiceCount}; output: ${outputCount}; choice keys: ${choiceKeys}; message keys: ${messageKeys}; message.content: ${messageContentType})`;
  }

  private describeValueType(value: unknown): string {
    if (Array.isArray(value)) return 'array';
    if (value === null) return 'null';
    return typeof value;
  }

  private async sleep(ms: number) {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

  private formatThrownError(error: unknown): string {
    if (error instanceof Error && error.message.trim()) {
      return error.message.trim();
    }
    return 'network error';
  }

  private cleanText(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private toInteger(value: unknown) {
    if (typeof value === 'number' && Number.isInteger(value)) return value;
    if (typeof value === 'string' && value.trim()) {
      const parsed = Number.parseInt(value, 10);
      if (Number.isFinite(parsed)) return parsed;
    }
    return null;
  }

  private clamp(value: number, min: number, max: number) {
    return Math.max(min, Math.min(max, value));
  }

  private toReviewDto(review: {
    id: string;
    userId: string;
    uiLanguageCode: string;
    detectedLanguageCode: string | null;
    sourceText: string;
    correctedText: string | null;
    feedbackSummary: string | null;
    score: number | null;
    issueCount: number;
    pointsAwarded: number;
    tokenCost: number;
    model: string | null;
    createdAt: Date;
  }) {
    return {
      id: review.id,
      userId: review.userId,
      uiLanguageCode: review.uiLanguageCode,
      detectedLanguageCode: review.detectedLanguageCode,
      sourceText: review.sourceText,
      correctedText: review.correctedText ?? review.sourceText,
      feedbackSummary: review.feedbackSummary,
      score: review.score ?? 0,
      issueCount: review.issueCount,
      pointsAwarded: review.pointsAwarded,
      tokenCost: review.tokenCost,
      model: review.model,
      createdAt: review.createdAt.toISOString(),
    };
  }

  private async resolveUserId(userIdRaw: string): Promise<string> {
    if (!userIdRaw || userIdRaw.startsWith('g-')) {
      throw new UnauthorizedException('AI writing review is available only for authenticated users');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userIdRaw },
      select: { id: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user.id;
  }
}
