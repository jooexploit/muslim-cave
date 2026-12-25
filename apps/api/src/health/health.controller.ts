import { Controller, Get } from '@nestjs/common';
import { HealthStatus } from '@muslim-cave/types';
import { HealthService } from './health.service';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  async getHealth(): Promise<HealthStatus> {
    return this.healthService.checkHealth();
  }
}
