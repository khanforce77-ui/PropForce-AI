import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import type { PrismaClient } from '@propforce/db';
import { APP_CONFIG, type AppConfig } from '../config/env';
import { PRISMA } from '../database/database.module';
import { AuthController, MeController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { DbThrottlerStorage } from './db-throttler.storage';
import { AuthService } from './auth.service';
import { JwtService } from './jwt.service';
import { MfaService } from './mfa.service';
import { OTP_WHATSAPP_CLIENT, WhatsAppOtpService } from './whatsapp-otp.service';
import { CloudApiClient, FakeWhatsAppClient, type WhatsAppClient } from '@propforce/whatsapp';

@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [APP_CONFIG, PRISMA],
      useFactory: (config: AppConfig, prisma: PrismaClient) => ({
        throttlers: [{ name: 'default', ttl: 60_000, limit: config.authRateLimitPerMinute }],
        // Serverless runs many short-lived instances, so deployed environments keep counters in
        // Postgres; local development and most tests use the in-memory store.
        ...(config.rateLimitStore === 'database'
          ? { storage: new DbThrottlerStorage(prisma) }
          : {}),
      }),
    }),
  ],
  controllers: [AuthController, MeController],
  providers: [
    AuthService,
    JwtService,
    MfaService,
    AuthGuard,
    WhatsAppOtpService,
    {
      // Codes go out from PropForce's own number, not an agency's, so this client is separate.
      provide: OTP_WHATSAPP_CLIENT,
      inject: [APP_CONFIG],
      useFactory: (c: AppConfig): WhatsAppClient | null =>
        !c.whatsapp.otp
          ? null
          : c.whatsapp.provider === 'fake'
            ? new FakeWhatsAppClient()
            : new CloudApiClient({ graphVersion: c.whatsapp.graphVersion }),
    },
  ],
  exports: [AuthService, AuthGuard, MfaService],
})
export class AuthModule {}
