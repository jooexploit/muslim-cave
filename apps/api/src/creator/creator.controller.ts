import { Controller, Get, Param } from '@nestjs/common';
import { Creator, CreatorDetails } from '@muslim-cave/types';
import { CreatorService } from './creator.service';

@Controller('creators')
export class CreatorController {
  constructor(private readonly creatorService: CreatorService) {}

  @Get()
  async getCreators(): Promise<Creator[]> {
    return this.creatorService.findAllPublic();
  }

  @Get(':slug')
  async getCreatorBySlug(@Param('slug') slug: string): Promise<CreatorDetails> {
    return this.creatorService.findBySlugPublic(slug);
  }
}
