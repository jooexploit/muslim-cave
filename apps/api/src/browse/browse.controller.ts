import { Controller, Get } from '@nestjs/common';
import { BrowseService } from './browse.service';
import { ApiResponse, BrowseSection } from '@muslim-cave/types';

@Controller('browse-sections')
export class BrowseController {
  constructor(private readonly browseService: BrowseService) {}

  @Get()
  async getBrowseSections(): Promise<ApiResponse<BrowseSection[]>> {
    const sections = await this.browseService.getPublicSections();
    return {
      success: true,
      data: sections,
      timestamp: new Date().toISOString(),
    };
  }
}
