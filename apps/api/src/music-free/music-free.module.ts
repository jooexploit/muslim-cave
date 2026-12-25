import { Module, forwardRef } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { StorageModule } from '../storage/storage.module';
import { AdminModule } from '../admin/admin.module';
import { AudioValidationService } from './audio-validation.service';
import { VocalSeparationService } from './vocal-separation.service';
import { SilenceTrimmingService } from './silence-trimming.service';
import { VideoProcessingService } from './video-processing.service';
import { SocialMediaAudioService } from './social-media-audio.service';
import { ProcessingJobService } from './processing-job.service';
import { MusicFreeWorkerService } from './music-free-worker.service';
import { MusicFreeService } from './music-free.service';
import { AdminMusicFreeService } from './admin-music-free.service';
import { MusicFreeController } from './music-free.controller';
import { AdminMusicFreeController } from './admin-music-free.controller';
import { TelegramBotService } from './telegram/telegram-bot.service';
import { TelegramController } from './telegram/telegram.controller';

@Module({
  imports: [PrismaModule, StorageModule, forwardRef(() => AdminModule)],
  controllers: [MusicFreeController, AdminMusicFreeController, TelegramController],
  providers: [
    AudioValidationService,
    VocalSeparationService,
    SilenceTrimmingService,
    VideoProcessingService,
    SocialMediaAudioService,
    ProcessingJobService,
    MusicFreeWorkerService,
    MusicFreeService,
    AdminMusicFreeService,
    TelegramBotService,
  ],
  exports: [
    MusicFreeService,
    AdminMusicFreeService,
    MusicFreeWorkerService,
    SocialMediaAudioService,
    ProcessingJobService,
    AudioValidationService,
    SilenceTrimmingService,
    VideoProcessingService,
    TelegramBotService,
  ],
})
export class MusicFreeModule {}
