import { Module, forwardRef } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AdminModule } from '../admin/admin.module';
import { RadioStationsService } from './radio-stations.service';
import { RadioStationsController } from './radio-stations.controller';
import { RadioStationValidatorService } from './radio-station-validator.service';

@Module({
  imports: [PrismaModule, forwardRef(() => AdminModule)],
  controllers: [RadioStationsController],
  providers: [RadioStationsService, RadioStationValidatorService],
  exports: [RadioStationsService, RadioStationValidatorService],
})
export class RadioStationsModule {}
