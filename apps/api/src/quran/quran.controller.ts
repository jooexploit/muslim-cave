import { Controller, Get, Param, Query, ParseIntPipe } from '@nestjs/common';
import { QuranService, GetRecitersQuery } from './quran.service';

@Controller('quran')
export class QuranController {
  constructor(private readonly quranService: QuranService) {}

  @Get('surahs')
  getSurahs() {
    return {
      success: true,
      data: this.quranService.getCanonicalSurahs(),
      timestamp: new Date().toISOString(),
    };
  }

  @Get('surahs/:number/recordings')
  async getSurahRecordings(
    @Param('number', ParseIntPipe) surahNumber: number,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    const data = await this.quranService.getSurahRecordings(surahNumber, {
      page,
      limit,
    });
    return {
      success: true,
      data,
      timestamp: new Date().toISOString(),
    };
  }

  @Get('reciters')
  async getReciters(@Query() query: GetRecitersQuery) {
    const data = await this.quranService.getReciters(query);
    return {
      success: true,
      data,
      timestamp: new Date().toISOString(),
    };
  }

  @Get('reciters/:slug')
  async getReciterBySlug(@Param('slug') slug: string) {
    const data = await this.quranService.getReciterBySlug(slug);
    return {
      success: true,
      data,
      timestamp: new Date().toISOString(),
    };
  }

  @Get('mushafs/:idOrSlug')
  async getMushafById(@Param('idOrSlug') idOrSlug: string) {
    const data = await this.quranService.getMushafById(idOrSlug);
    return {
      success: true,
      data,
      timestamp: new Date().toISOString(),
    };
  }

  @Get('search')
  async search(@Query('q') q: string) {
    const data = await this.quranService.searchQuran(q || '');
    return {
      success: true,
      data,
      timestamp: new Date().toISOString(),
    };
  }
}
