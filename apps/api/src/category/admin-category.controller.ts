import {
  Controller,
  Get,
  Query,
  Headers,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Category } from '@muslim-cave/types';
import { CategoryService } from './category.service';

@Controller('admin/categories')
export class AdminCategoryController {
  constructor(
    private readonly categoryService: CategoryService,
    private readonly configService: ConfigService,
  ) {}

  @Get()
  async getCategories(
    @Headers('x-admin-key') adminKey?: string,
    @Query('includeHidden') includeHidden?: string | boolean,
  ): Promise<Category[]> {
    const configuredKey = this.configService.get<string>(
      'ADMIN_API_KEY',
      'dev-admin-secret',
    );

    if (!adminKey || adminKey !== configuredKey) {
      throw new UnauthorizedException(
        'Administrative access required. Provide a valid x-admin-key header.',
      );
    }

    const isIncludeHidden =
      includeHidden === undefined
        ? true
        : includeHidden === true ||
          includeHidden === 'true' ||
          includeHidden === '1';

    return this.categoryService.findAll({ includeHidden: isIncludeHidden });
  }
}
