import { Controller, Get } from '@nestjs/common';
import { Category } from '@muslim-cave/types';
import { CategoryService } from './category.service';

@Controller('categories')
export class CategoryController {
  constructor(private readonly categoryService: CategoryService) {}

  @Get()
  async getCategories(): Promise<Category[]> {
    // Public endpoint strictly returns only visible, active categories
    return this.categoryService.findAll({ includeHidden: false });
  }
}
