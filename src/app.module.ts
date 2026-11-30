import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './database/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { PublicModule } from './modules/public/public.module';
import { AdminModule } from './modules/admin/admin.module';
import { ActivityLogsModule } from './modules/activity-logs/activity-logs.module';
import { BookingModule } from './modules/bookings/bookings.module';
import { CustomerPortalModule } from './modules/customer-portal/customer-portal.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { IntegrationsModule } from './integrations/integrations.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { ReportsModule } from './modules/reports/reports.module';
import { SettingsModule } from './modules/settings/settings.module';
import { RefundsModule } from './modules/refunds/refunds.module';
import { MediaModule } from './modules/media/media.module';
import { HealthModule } from './modules/health/health.module';
import { ScheduleModule } from '@nestjs/schedule';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { GuidesModule } from './modules/guides/guides.module';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import configuration from './config/configuration';
import databaseConfig from './config/database.config';
import jwtConfig from './config/jwt.config';
import mailConfig from './config/mail.config';
import { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { RequestLoggerMiddleware } from './common/middleware/request-logger.middleware';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env', '../.env'], expandVariables: true, load: [configuration, databaseConfig, jwtConfig, mailConfig], validate: (env) => { const keys=['JWT_ACCESS_SECRET','JWT_REFRESH_SECRET','JWT_RESET_SECRET']; for (const key of ['DATABASE_URL',...keys]) { if (!env[key] || (key.startsWith('JWT_') && (String(env[key]).length < 32 || String(env[key]).includes('replace_with')))) throw new Error(`${key} must be configured${key.startsWith('JWT_') ? ' with a unique random secret of at least 32 characters' : ''}`); } if(new Set(keys.map(key=>env[key])).size!==keys.length)throw new Error('JWT secrets must be different from one another'); return env; } }),
    PrismaModule,
    IntegrationsModule,
    AuthModule,
    PublicModule,
    BookingModule,
    PaymentsModule,
    ReportsModule,
    SettingsModule,
    RefundsModule,
    MediaModule,
    HealthModule,
    NotificationsModule,
    GuidesModule,
    CustomerPortalModule,
    DashboardModule,
    AdminModule,
    ActivityLogsModule,
  ],
providers: [
  {
    provide: APP_GUARD,
    useClass: ThrottlerGuard,
  },
],
})
export class AppModule implements NestModule { configure(consumer: MiddlewareConsumer) { consumer.apply(RequestLoggerMiddleware).forRoutes('*'); } }
