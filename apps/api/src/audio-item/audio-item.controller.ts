import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  GetAudioItemsQuery,
  PaginatedResponse,
  PublicAudioItem,
} from '@muslim-cave/types';
import { AudioItemService } from './audio-item.service';

@Controller('audio-items')
export class AudioItemController {
  constructor(private readonly audioItemService: AudioItemService) {}

  @Get()
  async getAudioItems(
    @Query('categoryId') categoryId?: string,
    @Query('creatorId') creatorId?: string,
    @Query('seriesId') seriesId?: string,
    @Query('surahNumber') surahNumber?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('q') q?: string,
  ): Promise<PaginatedResponse<PublicAudioItem>> {
    const rawSearch = (search || q)?.trim();
    const query: GetAudioItemsQuery = {
      categoryId,
      creatorId,
      seriesId,
      surahNumber: surahNumber ? parseInt(surahNumber, 10) : undefined,
      ...(rawSearch ? { search: rawSearch } : {}),
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
    };

    return this.audioItemService.findAllPublic(query);
  }

  @Get(':slug')
  async getAudioItemBySlug(
    @Param('slug') slug: string,
  ): Promise<PublicAudioItem> {
    return this.audioItemService.findBySlugPublic(slug);
  }
}
