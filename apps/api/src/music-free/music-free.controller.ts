import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Body,
  Headers,
  Req,
  Res,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Request, Response } from 'express';
import { MusicFreeService } from './music-free.service';
import { TelegramBotService } from './telegram/telegram-bot.service';
import { MUSIC_FREE_CONSTANTS } from './music-free.constants';
import {
  UserAuthGuard,
  OptionalUserAuthGuard,
  AuthenticatedUserRequest,
} from '../user-auth/user-auth.guard';
import {
  ApiResponse,
  MusicFreeSearchResultItem,
  WebAudioSearchResult,
  MusicFreeAsset as SharedMusicFreeAsset,
  MusicFreeJob as SharedMusicFreeJob,
  CreateMusicFreeJobDto,
  PublicAudioItem,
  CreateTelegramLinkTokenDto,
  TelegramLinkTokenResponse,
  TelegramLinkStatusResponse,
  TelegramSubscriptionStatusResponse,
  ClaimMusicFreeJobDto,
} from '@muslim-cave/types';

@Controller('music-free')
export class MusicFreeController {
  constructor(
    private readonly musicFreeService: MusicFreeService,
    private readonly telegramBotService: TelegramBotService,
  ) {}

  @Get('invite/status')
  @UseGuards(UserAuthGuard)
  async inviteStatus(
    @Req() req: AuthenticatedUserRequest,
  ): Promise<ApiResponse<{ hasAccess: boolean }>> {
    return {
      success: true,
      data: { hasAccess: await this.musicFreeService.hasInviteAccess(req.user?.id) },
      timestamp: new Date().toISOString(),
    };
  }

  @Post('invite/redeem')
  @UseGuards(UserAuthGuard)
  async redeemInvite(
    @Body('code') code: string,
    @Req() req: AuthenticatedUserRequest,
  ): Promise<ApiResponse<{ hasAccess: boolean }>> {
    if (!code) throw new BadRequestException('Invite code is required.');
    const { sessionTokenHash } = this.musicFreeService.resolveSession(req);
    const result = await this.musicFreeService.redeemInviteCode(code, req.user!.id, sessionTokenHash);
    return { success: true, data: result, timestamp: new Date().toISOString() };
  }

  /**
   * Search for eligible audio items in the catalog.
   */
  @Get('search')
  @UseGuards(UserAuthGuard)
  async search(
    @Query('q') query?: string,
    @Req() req?: AuthenticatedUserRequest,
  ): Promise<ApiResponse<MusicFreeSearchResultItem[]>> {
    await this.musicFreeService.requireInviteAccess(req?.user?.id);
    const results = await this.musicFreeService.searchEligibleCatalog(query || '');
    return {
      success: true,
      data: results,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Search online audio sources (YouTube, web audio) for songs to separate.
   */
  @Get('web-search')
  @UseGuards(UserAuthGuard)
  async webSearch(
    @Query('q') query?: string,
    @Req() req?: AuthenticatedUserRequest,
  ): Promise<ApiResponse<WebAudioSearchResult[]>> {
    await this.musicFreeService.requireInviteAccess(req?.user?.id);
    const results = await this.musicFreeService.searchWebAudio(query || '');
    return {
      success: true,
      data: results,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Inspect any online audio or social media URL to extract metadata before separation.
   * Requires Telegram authentication.
   */
  @Post('inspect-url')
  @UseGuards(UserAuthGuard)
  async inspectUrl(
    @Body('url') rawUrl: string,
    @Req() req?: AuthenticatedUserRequest,
  ): Promise<ApiResponse<any>> {
    await this.musicFreeService.requireInviteAccess(req?.user?.id);
    const meta = await this.musicFreeService.inspectUrl(rawUrl);
    return {
      success: true,
      data: meta,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Upload an authorized audio file for vocal separation.
   * Requires Telegram authentication.
   */
  @Post('upload')
  @UseGuards(UserAuthGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: MUSIC_FREE_CONSTANTS.MAX_UPLOAD_SIZE_BYTES,
      },
    }),
  )
  async upload(
    @UploadedFile() file: Express.Multer.File,
    @Body('modelPreset') modelPreset: string | undefined,
    @Body('outputTarget') outputTarget: 'AUDIO' | 'VIDEO' | undefined,
    @Req() req: AuthenticatedUserRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiResponse<SharedMusicFreeJob>> {
    if (!file) {
      throw new BadRequestException('Media file is required for upload.');
    }

    await this.musicFreeService.requireInviteAccess(req.user?.id);

    const userId = req.user?.id;
    if (!userId) {
      throw new BadRequestException('Authenticated user ID not found.');
    }

    const { sessionTokenHash } = this.musicFreeService.resolveSession(req, res);
    const { job, isCachedHit } = await this.musicFreeService.createUploadJob(
      file,
      sessionTokenHash,
      modelPreset || MUSIC_FREE_CONSTANTS.DEFAULT_MODEL_PRESET,
      outputTarget,
      userId,
    );

    return {
      success: true,
      data: this.musicFreeService.serializeJob(job, isCachedHit),
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Initiate separation for a catalog item or remote audio URL (or reuse cached asset).
   * Requires Telegram authentication.
   */
  @Post('jobs')
  @UseGuards(UserAuthGuard)
  async createJob(
    @Body() dto: CreateMusicFreeJobDto,
    @Req() req: AuthenticatedUserRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiResponse<SharedMusicFreeJob>> {
    if (!dto) {
      throw new BadRequestException('Request body is required.');
    }

    await this.musicFreeService.requireInviteAccess(req.user?.id);

    const userId = req.user?.id;
    if (!userId) {
      throw new BadRequestException('Authenticated user ID not found.');
    }

    const { sessionTokenHash } = this.musicFreeService.resolveSession(req, res);

    if (dto.sourceType === 'EXTERNAL_URL' || dto.externalUrl) {
      if (!dto.externalUrl) {
        throw new BadRequestException('externalUrl is required for external audio separation.');
      }
      const { job, isCachedHit } = await this.musicFreeService.createExternalUrlJob(
        dto.externalUrl,
        sessionTokenHash,
        dto.modelPreset || MUSIC_FREE_CONSTANTS.DEFAULT_MODEL_PRESET,
        dto.title,
        dto.outputTarget || 'AUDIO',
        userId,
      );

      return {
        success: true,
        data: this.musicFreeService.serializeJob(job, isCachedHit),
        timestamp: new Date().toISOString(),
      };
    }

    if (!dto.catalogItemId) {
      throw new BadRequestException('catalogItemId or externalUrl is required.');
    }

    const { job, isCachedHit } = await this.musicFreeService.createCatalogJob(
      dto.catalogItemId,
      sessionTokenHash,
      dto.modelPreset || MUSIC_FREE_CONSTANTS.DEFAULT_MODEL_PRESET,
      userId,
    );

    return {
      success: true,
      data: this.musicFreeService.serializeJob(job, isCachedHit),
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Retrieve the active or most recent processing job for the user/session.
   */
  @Get('jobs/active')
  @UseGuards(OptionalUserAuthGuard)
  async getActiveJob(
    @Req() req: AuthenticatedUserRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiResponse<SharedMusicFreeJob | null>> {
    await this.musicFreeService.requireInviteAccess(req.user?.id);
    const { sessionTokenHash } = this.musicFreeService.resolveSession(req, res);
    const userId = req.user?.id;
    const job = await this.musicFreeService.getActiveSessionJob(sessionTokenHash, userId);

    return {
      success: true,
      data: job ? this.musicFreeService.serializeJob(job) : null,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Securely claims a job from an expiring access link (e.g. from Telegram button).
   */
  @Post('jobs/claim')
  @UseGuards(UserAuthGuard)
  async claimJob(
    @Body() dto: ClaimMusicFreeJobDto,
    @Req() req: AuthenticatedUserRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<
    ApiResponse<{
      job: SharedMusicFreeJob;
      asset?: SharedMusicFreeAsset | null;
      playableItem?: PublicAudioItem | null;
    }>
  > {
    await this.musicFreeService.requireInviteAccess(req.user?.id);
    if (!dto?.jobId || !dto?.claimToken) {
      throw new BadRequestException('jobId and claimToken are required.');
    }
    const { sessionTokenHash } = this.musicFreeService.resolveSession(req, res);
    const userId = req.user?.id;
    const { job, asset } = await this.musicFreeService.claimJob(
      dto.jobId,
      dto.claimToken,
      sessionTokenHash,
      userId,
    );

    return {
      success: true,
      data: {
        job: this.musicFreeService.serializeJob(job),
        asset: asset ? this.musicFreeService.serializeAsset(asset) : null,
        playableItem: asset ? this.musicFreeService.toPublicAudioItem(asset) : null,
      },
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Generates a unique, secure, short-lived linking token and deep link for Telegram bot.
   */
  @Post('telegram/link-token')
  async createTelegramLinkToken(
    @Body() dto: CreateTelegramLinkTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiResponse<TelegramLinkTokenResponse>> {
    if (!dto?.jobId) {
      throw new BadRequestException('jobId is required to connect Telegram.');
    }
    const { sessionTokenHash } = this.musicFreeService.resolveSession(req, res);
    const result = await this.telegramBotService.createLinkingToken(
      dto.jobId,
      sessionTokenHash,
      dto.language || 'ar',
    );

    return {
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Polls linking confirmation status of a Telegram token.
   */
  @Get('telegram/link-status')
  async getTelegramLinkStatus(
    @Query('token') token: string,
  ): Promise<ApiResponse<TelegramLinkStatusResponse>> {
    if (!token) {
      throw new BadRequestException('token query parameter is required.');
    }
    const result = await this.telegramBotService.checkLinkStatus(token);
    return {
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Checks whether the current anonymous session already has Telegram notifications enabled.
   */
  @Get('telegram/status')
  async getTelegramSessionStatus(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiResponse<TelegramSubscriptionStatusResponse>> {
    const { sessionTokenHash } = this.musicFreeService.resolveSession(req, res);
    const result = await this.telegramBotService.getSubscriptionStatus(sessionTokenHash);
    return {
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Disables or disconnects Telegram notifications for the current session.
   */
  @Post('telegram/disconnect')
  async disconnectTelegram(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiResponse<{ disconnected: boolean }>> {
    const { sessionTokenHash } = this.musicFreeService.resolveSession(req, res);
    await this.telegramBotService.disconnectSession(sessionTokenHash);
    return {
      success: true,
      data: { disconnected: true },
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Retrieve real status of a processing or completed job.
   */
  @Get('jobs/:jobId')
  @UseGuards(UserAuthGuard)
  async getJob(
    @Param('jobId') jobId: string,
    @Req() req: AuthenticatedUserRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiResponse<SharedMusicFreeJob>> {
    await this.musicFreeService.requireInviteAccess(req.user?.id);
    const { sessionTokenHash } = this.musicFreeService.resolveSession(req, res);
    const userId = req.user?.id;
    const { job } = await this.musicFreeService.getJobStatus(jobId, sessionTokenHash, userId);

    return {
      success: true,
      data: this.musicFreeService.serializeJob(job),
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Cancel all pending or running separation jobs for the current user/session.
   */
  @Post('jobs/cancel-all')
  @UseGuards(UserAuthGuard)
  async cancelAllJobs(
    @Req() req: AuthenticatedUserRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiResponse<{ cancelledCount: number; remainingActive: number }>> {
    await this.musicFreeService.requireInviteAccess(req.user?.id);
    const { sessionTokenHash } = this.musicFreeService.resolveSession(req, res);
    const userId = req.user?.id;
    const result = await this.musicFreeService.cancelAllJobs(sessionTokenHash, userId);

    return {
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Cancel a pending or running separation job.
   */
  @Post('jobs/:jobId/cancel')
  @UseGuards(UserAuthGuard)
  async cancelJob(
    @Param('jobId') jobId: string,
    @Req() req: AuthenticatedUserRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiResponse<SharedMusicFreeJob>> {
    await this.musicFreeService.requireInviteAccess(req.user?.id);
    const { sessionTokenHash } = this.musicFreeService.resolveSession(req, res);
    const userId = req.user?.id;
    const job = await this.musicFreeService.cancelJob(jobId, sessionTokenHash, userId);

    return {
      success: true,
      data: this.musicFreeService.serializeJob(job),
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Retrieve vocal asset details and player-compatible item.
   */
  @Get('assets/:assetId')
  @UseGuards(UserAuthGuard)
  async getAsset(
    @Param('assetId') assetId: string,
    @Req() req: AuthenticatedUserRequest,
    @Res({ passthrough: true }) res: Response,
    @Query('claim') claimToken?: string,
  ): Promise<ApiResponse<{ asset: SharedMusicFreeAsset; playableItem: PublicAudioItem }>> {
    await this.musicFreeService.requireInviteAccess(req.user?.id);
    const { sessionTokenHash } = this.musicFreeService.resolveSession(req, res);
    const userId = req.user?.id;
    const asset = await this.musicFreeService.getAsset(
      assetId,
      sessionTokenHash,
      claimToken,
      userId,
    );
    const playableItem = this.musicFreeService.toPublicAudioItem(asset);

    return {
      success: true,
      data: {
        asset: this.musicFreeService.serializeAsset(asset),
        playableItem,
      },
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Stream vocals-only audio with RFC 7233 range support.
   */
  @Get('stream/:assetId')
  @UseGuards(UserAuthGuard)
  async stream(
    @Param('assetId') assetId: string,
    @Headers('range') rangeHeader: string | undefined,
    @Req() req: AuthenticatedUserRequest,
    @Res() res: Response,
    @Query('claim') claimToken?: string,
  ): Promise<void> {
    await this.musicFreeService.requireInviteAccess(req.user?.id);
    const { sessionTokenHash } = this.musicFreeService.resolveSession(req, res);
    const userId = req.user?.id;
    await this.musicFreeService.streamAsset(
      assetId,
      rangeHeader,
      sessionTokenHash,
      res,
      claimToken,
      userId,
    );
  }

  /**
   * Download vocals-only audio file as an attachment.
   */
  @Get('download/:assetId')
  @UseGuards(UserAuthGuard)
  async download(
    @Param('assetId') assetId: string,
    @Req() req: AuthenticatedUserRequest,
    @Res() res: Response,
    @Query('claim') claimToken?: string,
  ): Promise<void> {
    await this.musicFreeService.requireInviteAccess(req.user?.id);
    const { sessionTokenHash } = this.musicFreeService.resolveSession(req, res);
    const userId = req.user?.id;
    await this.musicFreeService.downloadAsset(
      assetId,
      sessionTokenHash,
      res,
      claimToken,
      userId,
    );
  }
}
