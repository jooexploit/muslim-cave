import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  Req,
} from '@nestjs/common';
import { AdminAuthGuard, AuthenticatedAdminRequest } from '../auth/admin-auth.guard';
import { AdminBrowseService } from './admin-browse.service';
import {
  ApiResponse,
  BrowseSection,
  CreateBrowseSectionDto,
  UpdateBrowseSectionDto,
  ReorderBrowseSectionsDto,
} from '@muslim-cave/types';

@Controller('admin/browse-sections')
@UseGuards(AdminAuthGuard)
export class AdminBrowseController {
  constructor(private readonly browseService: AdminBrowseService) {}

  @Get()
  async getSections(): Promise<ApiResponse<BrowseSection[]>> {
    const sections = await this.browseService.findAll();
    return {
      success: true,
      data: sections,
      timestamp: new Date().toISOString(),
    };
  }

  @Get(':id')
  async getSection(@Param('id') id: string): Promise<ApiResponse<BrowseSection>> {
    const section = await this.browseService.findById(id);
    return {
      success: true,
      data: section,
      timestamp: new Date().toISOString(),
    };
  }

  @Post()
  async createSection(
    @Body() dto: CreateBrowseSectionDto,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<BrowseSection>> {
    const section = await this.browseService.create(dto, req.adminUser?.id);
    return {
      success: true,
      data: section,
      timestamp: new Date().toISOString(),
    };
  }

  @Patch(':id')
  async updateSection(
    @Param('id') id: string,
    @Body() dto: UpdateBrowseSectionDto,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<BrowseSection>> {
    const section = await this.browseService.update(id, dto, req.adminUser?.id);
    return {
      success: true,
      data: section,
      timestamp: new Date().toISOString(),
    };
  }

  @Delete(':id')
  async deleteSection(
    @Param('id') id: string,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<{ deleted: boolean }>> {
    const result = await this.browseService.delete(id, req.adminUser?.id);
    return {
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    };
  }

  @Post('reorder')
  async reorderSections(
    @Body() dto: ReorderBrowseSectionsDto,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<BrowseSection[]>> {
    const sections = await this.browseService.reorder(dto.items, req.adminUser?.id);
    return {
      success: true,
      data: sections,
      timestamp: new Date().toISOString(),
    };
  }
}
