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
import {
  AdminAuthGuard,
  AuthenticatedAdminRequest,
} from '../auth/admin-auth.guard';
import { RadioStationsService } from '../../radio-stations/radio-stations.service';
import {
  ApiResponse,
  AdminRadioStation,
  CreateRadioStationDto,
  UpdateRadioStationDto,
  TestRadioSourceResult,
  RadioStationType,
  ContentStatus,
} from '@muslim-cave/types';

@Controller('admin/radio-stations')
@UseGuards(AdminAuthGuard)
export class AdminRadioStationsController {
  constructor(private readonly radioStationsService: RadioStationsService) {}

  @Get()
  async getRadioStations(
    @Query('status') status?: ContentStatus,
    @Query('country') country?: string,
    @Query('stationType') stationType?: RadioStationType,
    @Query('q') q?: string,
  ): Promise<ApiResponse<AdminRadioStation[]>> {
    const stations = await this.radioStationsService.findAllAdmin({
      status,
      country,
      stationType,
      q,
    });
    return {
      success: true,
      data: stations,
      timestamp: new Date().toISOString(),
    };
  }

  @Get(':id')
  async getRadioStation(
    @Param('id') id: string,
  ): Promise<ApiResponse<AdminRadioStation>> {
    const station = await this.radioStationsService.findByIdAdmin(id);
    return {
      success: true,
      data: station,
      timestamp: new Date().toISOString(),
    };
  }

  @Post()
  async createRadioStation(
    @Body() dto: CreateRadioStationDto,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<AdminRadioStation>> {
    const station = await this.radioStationsService.create(
      dto,
      req.adminUser?.id,
    );
    return {
      success: true,
      data: station,
      timestamp: new Date().toISOString(),
    };
  }

  @Patch(':id')
  async updateRadioStation(
    @Param('id') id: string,
    @Body() dto: UpdateRadioStationDto,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<AdminRadioStation>> {
    const station = await this.radioStationsService.update(
      id,
      dto,
      req.adminUser?.id,
    );
    return {
      success: true,
      data: station,
      timestamp: new Date().toISOString(),
    };
  }

  @Post(':id/test-source')
  async testStationSource(
    @Param('id') id: string,
    @Body('streamUrl') streamUrlOverride?: string,
  ): Promise<ApiResponse<TestRadioSourceResult>> {
    const result = await this.radioStationsService.testSource(
      id,
      streamUrlOverride,
    );
    return {
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    };
  }

  @Post('test-source-url')
  async testSourceUrl(
    @Body('streamUrl') streamUrl: string,
  ): Promise<ApiResponse<TestRadioSourceResult>> {
    const result = await this.radioStationsService.testRawUrl(streamUrl);
    return {
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    };
  }

  @Post(':id/publish')
  async publishStation(
    @Param('id') id: string,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<AdminRadioStation>> {
    const station = await this.radioStationsService.publish(
      id,
      req.adminUser?.id,
    );
    return {
      success: true,
      data: station,
      timestamp: new Date().toISOString(),
    };
  }

  @Post(':id/unpublish')
  async unpublishStation(
    @Param('id') id: string,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<AdminRadioStation>> {
    const station = await this.radioStationsService.unpublish(
      id,
      req.adminUser?.id,
    );
    return {
      success: true,
      data: station,
      timestamp: new Date().toISOString(),
    };
  }

  @Post(':id/archive')
  async archiveStation(
    @Param('id') id: string,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<AdminRadioStation>> {
    const station = await this.radioStationsService.archive(
      id,
      req.adminUser?.id,
    );
    return {
      success: true,
      data: station,
      timestamp: new Date().toISOString(),
    };
  }

  @Delete(':id')
  async deleteStation(
    @Param('id') id: string,
    @Req() req: AuthenticatedAdminRequest,
  ): Promise<ApiResponse<{ deleted: boolean }>> {
    const result = await this.radioStationsService.delete(
      id,
      req.adminUser?.id,
    );
    return {
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    };
  }
}
