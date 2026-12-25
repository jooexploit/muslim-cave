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
import { AdminCreatorService } from './admin-creator.service';
import {
  ApiResponse,
  Creator,
  CreateCreatorDto,
  UpdateCreatorDto,
  PaginatedResponse,
} from '@muslim-cave/types';

@Controller('admin/creators')
@UseGuards(AdminAuthGuard)
export class AdminCreatorController {
  constructor(private readonly creatorService: AdminCreatorService) {}

  @Get()
  async getCreators(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
  ): Promise<ApiResponse<PaginatedResponse<Creator>>> {
    const pageNum = Math.max(1, parseInt(page || '1', 10));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit || '20', 10)));
    const result = await this.creatorService.findAll(pageNum, limitNum, search);

    return {
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    };
  }

  @Get(':id')
  async getCreator(@Param('id') id: string): Promise<ApiResponse<Creator>> {
    const creator = await this.creatorService.findById(id);
    return {
      success: true,
      data: creator,
      timestamp: new Date().toISOString(),
    };
  }

  @Post()
  async createCreator(
    @Body() dto: CreateCreatorDto,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<Creator>> {
    const creator = await this.creatorService.create(dto, req.adminUser?.id);
    return {
      success: true,
      data: creator,
      timestamp: new Date().toISOString(),
    };
  }

  @Patch(':id')
  async updateCreator(
    @Param('id') id: string,
    @Body() dto: UpdateCreatorDto,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<Creator>> {
    const creator = await this.creatorService.update(id, dto, req.adminUser?.id);
    return {
      success: true,
      data: creator,
      timestamp: new Date().toISOString(),
    };
  }

  @Delete(':id')
  async deleteCreator(
    @Param('id') id: string,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<{ deleted: boolean }>> {
    const result = await this.creatorService.delete(id, req.adminUser?.id);
    return {
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    };
  }
}
