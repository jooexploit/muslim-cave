import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { AdminAuthGuard, AuthenticatedAdminRequest } from '../auth/admin-auth.guard';
import { AdminCategoryService } from './admin-category.service';
import {
  ApiResponse,
  Category,
  CreateCategoryDto,
  UpdateCategoryDto,
} from '@muslim-cave/types';

@Controller('admin/categories')
@UseGuards(AdminAuthGuard)
export class AdminCategoryController {
  constructor(private readonly categoryService: AdminCategoryService) {}

  @Get()
  async getCategories(
    @Query('includeArchived') includeArchived?: string,
  ): Promise<ApiResponse<Category[]>> {
    const isIncludeArchived = includeArchived === 'true' || includeArchived === '1';
    const categories = await this.categoryService.findAll(isIncludeArchived);
    return {
      success: true,
      data: categories,
      timestamp: new Date().toISOString(),
    };
  }

  @Get(':id')
  async getCategory(@Param('id') id: string): Promise<ApiResponse<Category>> {
    const category = await this.categoryService.findById(id);
    return {
      success: true,
      data: category,
      timestamp: new Date().toISOString(),
    };
  }

  @Post()
  async createCategory(
    @Body() dto: CreateCategoryDto,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<Category>> {
    const category = await this.categoryService.create(dto, req.adminUser?.id);
    return {
      success: true,
      data: category,
      timestamp: new Date().toISOString(),
    };
  }

  @Patch(':id')
  async updateCategory(
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<Category>> {
    const category = await this.categoryService.update(id, dto, req.adminUser?.id);
    return {
      success: true,
      data: category,
      timestamp: new Date().toISOString(),
    };
  }

  @Delete(':id')
  async deleteCategory(
    @Param('id') id: string,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<{ deleted: boolean }>> {
    const result = await this.categoryService.delete(id, req.adminUser?.id);
    return {
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    };
  }
}
