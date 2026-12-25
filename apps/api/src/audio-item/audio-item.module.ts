import { Module } from '@nestjs/common';
import { AudioItemController } from './audio-item.controller';
import { AudioItemService } from './audio-item.service';
import { AudioIngestionService } from './audio-ingestion.service';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [StorageModule],
  controllers: [AudioItemController],
  providers: [AudioItemService, AudioIngestionService],
  exports: [AudioItemService, AudioIngestionService],
})
export class AudioItemModule {}
