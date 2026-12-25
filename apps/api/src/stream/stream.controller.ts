import { Controller, Get, Param, Headers, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { StreamService } from './stream.service';
import { AudioSourceType } from '@prisma/client';

@Controller('stream')
export class StreamController {
  constructor(private readonly streamService: StreamService) {}

  @Get(':audioItemId')
  async streamTrack(
    @Param('audioItemId') audioItemId: string,
    @Headers('range') rangeHeader: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const { source } = await this.streamService.resolvePlayableItem(audioItemId, req);

    if (source.sourceType === AudioSourceType.DIRECT_UPLOAD) {
      await this.streamService.streamDirectUpload(
        source.storageKey!,
        source.format,
        rangeHeader,
        res,
      );
    } else {
      await this.streamService.streamExternalUrl(
        source.externalUrl!,
        source.format,
        rangeHeader,
        res,
      );
    }
  }
}
