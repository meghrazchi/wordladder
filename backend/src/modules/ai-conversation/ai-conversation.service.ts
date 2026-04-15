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
import {
  AiConversationMessageRole,
  AiConversationSessionStatus,
  CEFRLevel,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RewardsService } from '../rewards/rewards.service';
import {
  SendConversationMessageDto,
  StartConversationSessionDto,
} from './dto/ai-conversation.dto';

const TOKENS_PER_AI_REPLY = 2;
const MAX_HISTORY_MESSAGES = 12;
const OPENAI_MAX_COMPLETION_TOKENS = 280;
const OPENAI_TRANSIENT_MAX_RETRIES = 2;
const OPENAI_RETRY_DELAY_MS = 700;
const DEFAULT_OPENAI_MODEL = 'gpt-5.2';
const COMPATIBILITY_FALLBACK_MODEL = 'gpt-4o-mini';
const BLOCKED_SCENARIO_PATTERNS: RegExp[] = [
  /\b(porn|pornography|xxx|nsfw|onlyfans|erotic|nude|nudes|fetish|bdsm|escort|hook ?up)\b/i,
  /\b(sex|sexual|sexting|sexchat)\b/i,
  /\b(rape|molest|incest|bestiality|child\s*sex|child\s*porn)\b/i,
  /\b(suicide|self[-\s]?harm|kill myself)\b/i,
  /\b(terrorism|terrorist|mass shooting|bomb making|murder instructions)\b/i,
];

type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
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

type AssistantReplyOptions = {
  forceModel?: string;
  allowModelFallback?: boolean;
};

@Injectable()
export class AiConversationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rewardsService: RewardsService,
    private readonly config: ConfigService,
  ) {}

  async startSession(dto: StartConversationSessionDto) {
    const userId = await this.resolveUserId(dto.userId);
    const scenario = this.normalizeScenario(dto.scenario);
    const uiLanguageCode = this.normalizeLanguageCode(dto.lang, 'en');
    const learningLanguageCode = this.normalizeLanguageCode(dto.learningLang, 'de');
    const deckWords = this.normalizeDeckWords(dto.deckWords);

    await this.assertEnoughTokens(userId, TOKENS_PER_AI_REPLY);

    const assistantText = await this.requestAssistantReply({
      scenario,
      level: dto.level,
      uiLanguageCode,
      learningLanguageCode,
      deckWords,
      history: [],
      userInstruction:
        'Start the roleplay with a short greeting and one simple follow-up question.',
    });

    const wallet = await this.rewardsService.spendTokens(
      userId,
      TOKENS_PER_AI_REPLY,
      'conversation_start',
      'AI conversation session start',
    );

    const now = new Date();
    const session = await this.prisma.aiConversationSession.create({
      data: {
        userId,
        scenario,
        level: dto.level,
        learningLanguageCode,
        uiLanguageCode,
        totalTurns: 1,
        totalUserMessages: 0,
        totalAssistantMessages: 1,
        startedAt: now,
        lastMessageAt: now,
        messages: {
          create: {
            role: AiConversationMessageRole.ASSISTANT,
            content: assistantText,
            tokenCost: TOKENS_PER_AI_REPLY,
          },
        },
      },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          take: 1,
        },
      },
    });

    return {
      session: this.toSessionDto(session, session.messages[0]?.content),
      wallet,
      messages: session.messages.map((message) => this.toMessageDto(message)),
    };
  }

  async sendMessage(sessionId: string, dto: SendConversationMessageDto) {
    const userId = await this.resolveUserId(dto.userId);
    const session = await this.prisma.aiConversationSession.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        userId: true,
        status: true,
        scenario: true,
        level: true,
        uiLanguageCode: true,
        learningLanguageCode: true,
      },
    });

    if (!session || session.userId !== userId) {
      throw new NotFoundException('Conversation session not found');
    }
    if (session.status !== AiConversationSessionStatus.ACTIVE) {
      throw new BadRequestException('Conversation session is closed');
    }

    const userMessage = dto.message.trim();
    const deckWords = this.normalizeDeckWords(dto.deckWords);
    if (!userMessage) {
      throw new BadRequestException('Message cannot be empty');
    }

    await this.assertEnoughTokens(userId, TOKENS_PER_AI_REPLY);

    const historyRows = await this.prisma.aiConversationMessage.findMany({
      where: { sessionId: session.id },
      orderBy: { createdAt: 'desc' },
      take: MAX_HISTORY_MESSAGES,
      select: {
        role: true,
        content: true,
      },
    });

    const history = [...historyRows]
      .reverse()
      .map((row) => ({
        role: row.role === AiConversationMessageRole.USER ? 'user' : 'assistant',
        content: row.content,
      })) as ChatMessage[];

    const assistantText = await this.requestAssistantReply({
      scenario: session.scenario,
      level: session.level,
      uiLanguageCode: session.uiLanguageCode,
      learningLanguageCode: session.learningLanguageCode,
      deckWords,
      history,
      userInstruction: userMessage,
    });

    const wallet = await this.rewardsService.spendTokens(
      userId,
      TOKENS_PER_AI_REPLY,
      'conversation_message',
      'AI conversation message',
    );

    const now = new Date();
    const [userRow, assistantRow, updatedSession] = await this.prisma.$transaction([
      this.prisma.aiConversationMessage.create({
        data: {
          sessionId: session.id,
          role: AiConversationMessageRole.USER,
          content: userMessage,
          tokenCost: 0,
        },
      }),
      this.prisma.aiConversationMessage.create({
        data: {
          sessionId: session.id,
          role: AiConversationMessageRole.ASSISTANT,
          content: assistantText,
          tokenCost: TOKENS_PER_AI_REPLY,
        },
      }),
      this.prisma.aiConversationSession.update({
        where: { id: session.id },
        data: {
          totalTurns: { increment: 1 },
          totalUserMessages: { increment: 1 },
          totalAssistantMessages: { increment: 1 },
          lastMessageAt: now,
        },
      }),
    ]);

    return {
      session: this.toSessionDto(updatedSession, assistantRow.content),
      wallet,
      messages: [this.toMessageDto(userRow), this.toMessageDto(assistantRow)],
    };
  }

  async listSessions(userIdRaw: string, page = 1, limit = 20) {
    const userId = await this.resolveUserId(userIdRaw);
    const resolvedPage = Math.max(1, page);
    const resolvedLimit = Math.min(50, Math.max(1, limit));
    const skip = (resolvedPage - 1) * resolvedLimit;

    const [total, rows] = await Promise.all([
      this.prisma.aiConversationSession.count({ where: { userId } }),
      this.prisma.aiConversationSession.findMany({
        where: { userId },
        orderBy: [{ lastMessageAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: resolvedLimit,
        include: {
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      }),
    ]);

    return {
      page: resolvedPage,
      limit: resolvedLimit,
      total,
      items: rows.map((session) => this.toSessionDto(session, session.messages[0]?.content)),
    };
  }

  async getSession(sessionId: string, userIdRaw: string) {
    const userId = await this.resolveUserId(userIdRaw);

    const session = await this.prisma.aiConversationSession.findUnique({
      where: { id: sessionId },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          take: 200,
        },
      },
    });

    if (!session || session.userId !== userId) {
      throw new NotFoundException('Conversation session not found');
    }

    return {
      session: this.toSessionDto(session, session.messages[session.messages.length - 1]?.content),
      messages: session.messages.map((message) => this.toMessageDto(message)),
    };
  }

  async closeSession(sessionId: string, userIdRaw: string) {
    const userId = await this.resolveUserId(userIdRaw);
    const session = await this.prisma.aiConversationSession.findUnique({
      where: { id: sessionId },
      select: { id: true, userId: true, status: true },
    });

    if (!session || session.userId !== userId) {
      throw new NotFoundException('Conversation session not found');
    }

    if (session.status === AiConversationSessionStatus.CLOSED) {
      return { status: AiConversationSessionStatus.CLOSED };
    }

    const updated = await this.prisma.aiConversationSession.update({
      where: { id: session.id },
      data: {
        status: AiConversationSessionStatus.CLOSED,
      },
    });

    return { status: updated.status };
  }

  private async assertEnoughTokens(userId: string, neededTokens: number) {
    const wallet = await this.rewardsService.getWalletByUserId(userId);
    if (wallet.aiTokens < neededTokens) {
      throw new BadRequestException(
        `Not enough AI tokens. Available ${wallet.aiTokens}, required ${neededTokens}.`,
      );
    }
  }

  private normalizeScenario(value?: string) {
    const cleaned = value?.trim();
    const scenario = (cleaned || 'Daily life conversation practice').slice(0, 240);
    if (this.containsBlockedScenarioTopic(scenario)) {
      throw new BadRequestException(
        'This topic is not allowed for conversation practice. Please choose a safe, appropriate topic.',
      );
    }
    return scenario;
  }

  private normalizeLanguageCode(value: string | undefined, fallback: string) {
    const code = value?.trim().toLowerCase();
    if (!code) return fallback;
    return code.slice(0, 10);
  }

  private normalizeDeckWords(values?: string[]) {
    if (!Array.isArray(values) || values.length === 0) return [] as string[];

    const seen = new Set<string>();
    const normalized: string[] = [];
    for (const value of values) {
      const word = value?.trim();
      if (!word) continue;
      if (word.length > 80) continue;
      const key = word.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      normalized.push(word);
      if (normalized.length >= 30) break;
    }
    return normalized;
  }

  private containsBlockedScenarioTopic(scenario: string) {
    return BLOCKED_SCENARIO_PATTERNS.some((pattern) => pattern.test(scenario));
  }

  private async requestAssistantReply(input: {
    scenario: string;
    level: CEFRLevel;
    uiLanguageCode: string;
    learningLanguageCode: string;
    deckWords: string[];
    history: ChatMessage[];
    userInstruction: string;
  }, options?: AssistantReplyOptions) {
    const apiKey = this.config.get<string>('OPENAI_API_KEY')?.trim();
    if (!apiKey) {
      throw new BadRequestException(
        'AI conversation is not configured. Set OPENAI_API_KEY in backend environment.',
      );
    }

    const configuredModel =
      this.config.get<string>('OPENAI_MODEL')?.trim() || DEFAULT_OPENAI_MODEL;
    const model = options?.forceModel?.trim() || configuredModel;
    const endpoint =
      this.config.get<string>('OPENAI_API_URL')?.trim() ||
      'https://api.openai.com/v1/chat/completions';

    const systemPrompt = [
      `You are a language conversation coach for ${input.learningLanguageCode} learners at ${input.level} level.`,
      `Scenario: ${input.scenario}.`,
      'Topic lock is mandatory: only discuss the active scenario.',
      'If the learner asks anything unrelated to the scenario, do not answer that request.',
      'For off-topic requests, reply with a brief redirect back to the scenario and ask one scenario-related follow-up question.',
      'Never provide unrelated facts, advice, coding help, or general Q&A outside the scenario.',
      'Never engage with harmful, sexual, or otherwise inappropriate requests; briefly refuse and redirect back to the scenario.',
      input.deckWords.length
        ? `Use the learner's active deck vocabulary naturally when relevant. Priority words: ${input.deckWords.join(', ')}.`
        : '',
      `Respond mainly in ${input.learningLanguageCode}. Keep responses short (2-4 sentences).`,
      `After your response, add one short feedback line in ${input.uiLanguageCode} that starts exactly with "Feedback:" and corrects the learner's last message if needed.`,
      'Always ask exactly one follow-up question to continue the conversation.',
      'Do not include markdown, XML, code blocks, or bullet lists.',
    ].join(' ');

    const messages = [
      { role: 'system', content: systemPrompt },
      ...input.history.map((message) => ({ role: message.role, content: message.content })),
      { role: 'user', content: input.userInstruction },
    ];

    const requestBodyBase = {
      model,
      messages,
    };

    let useLegacyMaxTokens = false;
    let includeTemperature = true;
    let response: Response | null = null;
    let errorPayloadRaw = '';
    let transientRetries = 0;

    for (let attempt = 0; attempt < 8; attempt += 1) {
      const requestBody: Record<string, unknown> = {
        ...requestBodyBase,
      };
      if (includeTemperature) {
        requestBody.temperature = 0.7;
      }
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

      if (response.status !== 400) {
        break;
      }

      const unsupportedMaxCompletion =
        /unsupported parameter:\s*'max_completion_tokens'|unknown parameter.*max_completion_tokens/i.test(
          errorPayloadRaw,
        );
      if (unsupportedMaxCompletion && !useLegacyMaxTokens) {
        useLegacyMaxTokens = true;
        continue;
      }

      const unsupportedTemperature =
        /unsupported (value|parameter):\s*'temperature'|temperature.*only the default|does not support .*temperature/i.test(
          errorPayloadRaw,
        );
      if (unsupportedTemperature && includeTemperature) {
        includeTemperature = false;
        continue;
      }

      if (response.status >= 500 && transientRetries < OPENAI_TRANSIENT_MAX_RETRIES) {
        transientRetries += 1;
        await this.sleep(OPENAI_RETRY_DELAY_MS * transientRetries);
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
            return await this.requestAssistantReply(input, {
              forceModel: fallbackModel,
              allowModelFallback: false,
            });
          } catch {
            // keep trying the next fallback model
          }
        }
      }

      const hint = this.buildPayloadHint(payload);
      throw new BadGatewayException(
        `OpenAI returned no assistant text for model "${model}".${hint ? ` ${hint}` : ''} Try OPENAI_MODEL=${DEFAULT_OPENAI_MODEL} or another chat-completions compatible model.`,
      );
    }

    return text;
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

    const directChoiceText = this.extractTextFromUnknown(firstChoice);
    if (directChoiceText) return directChoiceText;

    return null;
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
      Array.isArray(root.choices) && root.choices.length > 0 && root.choices[0] && typeof root.choices[0] === 'object'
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

  private async sleep(ms: number) {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

  private formatThrownError(error: unknown): string {
    if (error instanceof Error && error.message.trim()) {
      return error.message.trim();
    }
    return 'network error';
  }

  private describeValueType(value: unknown): string {
    if (Array.isArray(value)) return 'array';
    if (value === null) return 'null';
    return typeof value;
  }

  private cleanText(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private toSessionDto(
    session: {
      id: string;
      scenario: string;
      level: CEFRLevel;
      learningLanguageCode: string;
      uiLanguageCode: string;
      status: AiConversationSessionStatus;
      totalTurns: number;
      totalUserMessages: number;
      totalAssistantMessages: number;
      lastMessageAt: Date;
      startedAt: Date;
    },
    latestMessage?: string,
  ) {
    return {
      id: session.id,
      scenario: session.scenario,
      level: session.level,
      learningLanguageCode: session.learningLanguageCode,
      uiLanguageCode: session.uiLanguageCode,
      status: session.status,
      totalTurns: session.totalTurns,
      totalUserMessages: session.totalUserMessages,
      totalAssistantMessages: session.totalAssistantMessages,
      lastMessageAt: session.lastMessageAt.toISOString(),
      startedAt: session.startedAt.toISOString(),
      latestMessage: latestMessage?.slice(0, 160),
    };
  }

  private toMessageDto(message: {
    id: string;
    role: AiConversationMessageRole;
    content: string;
    tokenCost: number;
    createdAt: Date;
  }) {
    return {
      id: message.id,
      role: message.role,
      content: message.content,
      tokenCost: message.tokenCost,
      createdAt: message.createdAt.toISOString(),
    };
  }

  private async resolveUserId(userIdRaw: string): Promise<string> {
    if (!userIdRaw || userIdRaw.startsWith('g-')) {
      throw new UnauthorizedException('AI conversation is available only for authenticated users');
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
