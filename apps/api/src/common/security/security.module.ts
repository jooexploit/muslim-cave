import { Module, Global } from '@nestjs/common';
import { RateLimiterService, RateLimitGuard } from './rate-limiter.service';

@Global()
@Module({
  providers: [RateLimiterService, RateLimitGuard],
  exports: [RateLimiterService, RateLimitGuard],
})
export class SecurityModule {}
