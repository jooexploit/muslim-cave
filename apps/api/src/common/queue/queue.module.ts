import { Module, Global } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AudioProcessingQueueService } from './audio-processing.queue';
import { AudioProcessingWorkerService } from './audio-processing.worker';
import { ServerLoadProtectionService } from './server-load-protection.service';
import { AudioItemModule } from '../../audio-item/audio-item.module';

@Global()
@Module({
  imports: [ConfigModule, AudioItemModule],
  providers: [
    AudioProcessingQueueService,
    AudioProcessingWorkerService,
    ServerLoadProtectionService,
  ],
  exports: [
    AudioProcessingQueueService,
    AudioProcessingWorkerService,
    ServerLoadProtectionService,
  ],
})
export class QueueModule {}
