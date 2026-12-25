import { Module, Global } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { TelegramAuthService } from './telegram-auth.service';
import { UserAuthController } from './user-auth.controller';
import { UserAuthGuard, OptionalUserAuthGuard } from './user-auth.guard';

@Global()
@Module({
  imports: [PrismaModule],
  controllers: [UserAuthController],
  providers: [TelegramAuthService, UserAuthGuard, OptionalUserAuthGuard],
  exports: [TelegramAuthService, UserAuthGuard, OptionalUserAuthGuard],
})
export class UserAuthModule {}
