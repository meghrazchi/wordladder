import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Query,
  Param,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CEFRLevel, UserRole, UserStatus } from '@prisma/client';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RateLimit } from '../../common/decorators/rate-limit.decorator';
import { UpdateUserDto } from './dto/update-user.dto';
import { GrantUserTokensDto } from './dto/grant-user-tokens.dto';
import { BackfillVocabularyEmbeddingsDto } from './dto/backfill-vocabulary-embeddings.dto';

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@RateLimit({ limit: 120, windowMs: 60 * 1000, keyPrefix: 'admin' })
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('stats')
  stats() {
    return this.admin.stats();
  }

  @Get('users')
  users(
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('q') query?: string,
    @Query('status') status?: string,
    @Query('authMethod') authMethod?: string,
    @Query('convertedOnly') convertedOnly?: string,
  ) {
    const take = Math.min(Number(limit) || 20, 100);
    const skip = (Number(page) - 1) * take;
    return this.admin.listUsers(skip, take, query, status, authMethod, convertedOnly);
  }

  @Get('users/summary')
  usersSummary() {
    return this.admin.getUsersSummary();
  }

  @Patch('users/:id')
  updateUser(@Param('id') id: string, @Body() body: UpdateUserDto) {
    return this.admin.updateUser(id, body);
  }

  @Patch('users/:id/status')
  updateStatus(@Param('id') id: string, @Body('status') status: UserStatus) {
    return this.admin.updateUserStatus(id, status);
  }

  @Post('users/:id/resend-verification')
  resend(@Param('id') id: string) {
    return this.admin.resendVerification(id);
  }

  @Post('users/:id/delete')
  deleteUser(@Param('id') id: string) {
    return this.admin.deleteUser(id);
  }

  @Post('users/:id/reset-progress')
  resetProgress(@Param('id') id: string) {
    return this.admin.resetUserProgress(id);
  }

  @Post('users/:id/ai-tokens/grant')
  grantAiTokens(@Param('id') id: string, @Body() body: GrantUserTokensDto) {
    return this.admin.grantUserAiTokens(id, body.tokens, body.reason);
  }

  @Get('vocabulary')
  vocab(
    @Query('page') page = 1,
    @Query('limit') limit = 50,
    @Query('languageCode') languageCode?: string,
    @Query('level') level?: string,
    @Query('setId') setId?: string,
    @Query('moderationStatus') moderationStatus?: string,
    @Query('q') query?: string,
    @Query('hasEmbedding') hasEmbedding?: string,
  ) {
    const take = Math.min(Number(limit) || 50, 200);
    const skip = (Number(page) - 1) * take;
    return this.admin.listVocabulary(
      skip,
      take,
      languageCode,
      level,
      setId,
      moderationStatus,
      query,
      hasEmbedding,
    );
  }

  @Post('vocabulary')
  upsert(@Body() body: any) {
    return this.admin.upsertVocabulary(body.id ?? null, body);
  }

  @Get('vocabulary/moderation-summary')
  moderationSummary() {
    return this.admin.getVocabularyModerationSummary();
  }

  @Patch('vocabulary/:id/moderation')
  moderate(
    @Param('id') id: string,
    @Body() body: { moderationStatus: string; moderationNotes?: string },
  ) {
    return this.admin.updateVocabularyModeration(id, body.moderationStatus, body.moderationNotes);
  }

  @Post('vocabulary/:id/delete')
  delete(@Param('id') id: string) {
    return this.admin.deleteVocabulary(id);
  }

  @Post('vocabulary/embeddings/backfill')
  backfillVocabularyEmbeddings(@Body() body: BackfillVocabularyEmbeddingsDto) {
    return this.admin.backfillVocabularyEmbeddings(body);
  }

  @Get('vocabulary/embeddings/summary')
  vocabularyEmbeddingSummary(
    @Query('languageCode') languageCode?: string,
    @Query('level') level?: string,
    @Query('setId') setId?: string,
  ) {
    return this.admin.getVocabularyEmbeddingSummary({
      languageCode,
      level: level as CEFRLevel | undefined,
      setId,
    });
  }

  @Get('vocabulary/embeddings/summary/by-language-level')
  vocabularyEmbeddingSummaryByLanguageLevel(
    @Query('languageCode') languageCode?: string,
    @Query('level') level?: string,
    @Query('setId') setId?: string,
  ) {
    return this.admin.getVocabularyEmbeddingSummaryByLanguageLevel({
      languageCode,
      level: level as CEFRLevel | undefined,
      setId,
    });
  }

  @Get('vocabulary/:id')
  getOne(@Param('id') id: string) {
    return this.admin.getVocabulary(id);
  }

  @Get('vocab-sets')
  listSets(@Query('page') page = 1, @Query('limit') limit = 20) {
    const take = Math.min(Number(limit) || 20, 100);
    const skip = (Number(page) - 1) * take;
    return this.admin.listVocabSets(skip, take);
  }

  @Get('vocab-sets/:id/items')
  setItems(
    @Param('id') id: string,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ) {
    const take = Math.min(Number(limit) || 50, 200);
    const skip = (Number(page) - 1) * take;
    return this.admin.listSetItems(id, skip, take);
  }

  @Get('vocab-sets/:id')
  getSet(@Param('id') id: string) {
    return this.admin.getSet(id);
  }

  @Post('vocab-sets')
  upsertSet(@Body() body: any) {
    return this.admin.createOrUpdateSet(body);
  }

  @Post('vocab-sets/:id/delete')
  deleteSet(@Param('id') id: string) {
    return this.admin.deleteSet(id);
  }

  @Post('vocab-sets/:id/items')
  addItem(@Param('id') id: string, @Body() body: { vocabularyId: string; position?: number }) {
    return this.admin.addItemToSet(id, body.vocabularyId, body.position);
  }

  @Post('vocab-sets/:id/items/:vocabId/delete')
  removeItem(@Param('id') id: string, @Param('vocabId') vocabId: string) {
    return this.admin.removeItemFromSet(id, vocabId);
  }

  @Get('quizzes/stats')
  quizStats(
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.admin.quizStats(from, to);
  }

  @Get('quizzes/results')
  quizResults(
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('q') query?: string,
    @Query('level') level?: string,
    @Query('mode') mode?: string,
  ) {
    const take = Math.min(Number(limit) || 20, 100);
    const skip = (Number(page) - 1) * take;
    return this.admin.listQuizResults(skip, take, query, level, mode);
  }

  @Get('writing-reviews/stats')
  writingReviewStats(
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.admin.writingReviewStats(from, to);
  }

  @Get('writing-reviews/results')
  writingReviewResults(
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('q') query?: string,
    @Query('lang') lang?: string,
  ) {
    const take = Math.min(Number(limit) || 20, 100);
    const skip = (Number(page) - 1) * take;
    return this.admin.listWritingReviewResults(skip, take, query, lang);
  }
}
