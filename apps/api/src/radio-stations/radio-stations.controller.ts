import { Controller, Get, Param, Query, NotFoundException } from '@nestjs/common';
import {
  PublicRadioStation,
  GetRadioStationsQuery,
  RadioStationType,
} from '@muslim-cave/types';
import { RadioStationsService } from './radio-stations.service';

@Controller('radio-stations')
export class RadioStationsController {
  constructor(private readonly radioStationsService: RadioStationsService) {}

  @Get()
  async getRadioStations(
    @Query('categorySlug') categorySlug?: string,
    @Query('q') q?: string,
    @Query('country') country?: string,
    @Query('stationType') stationType?: RadioStationType,
  ): Promise<PublicRadioStation[]> {
    return this.radioStationsService.findAllPublic({
      categorySlug,
      q,
      country,
      stationType,
    });
  }

  @Get(':slug')
  async getRadioStationBySlug(
    @Param('slug') slug: string,
  ): Promise<PublicRadioStation> {
    const station = await this.radioStationsService.findBySlugPublic(slug);
    if (!station) {
      throw new NotFoundException(`Radio station not found with slug "${slug}"`);
    }
    return station;
  }
}
