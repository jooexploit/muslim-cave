import { Controller, Get, Param } from '@nestjs/common';
import { AudioSeries, AudioSeriesDetails } from '@muslim-cave/types';
import { SeriesService } from './series.service';

@Controller('series')
export class SeriesController {
  constructor(private readonly seriesService: SeriesService) {}

  @Get()
  async getSeries(): Promise<AudioSeries[]> {
    return this.seriesService.findAllPublic();
  }

  @Get(':slug')
  async getSeriesBySlug(@Param('slug') slug: string): Promise<AudioSeriesDetails> {
    return this.seriesService.findBySlugPublic(slug);
  }
}
