import { Module } from '@nestjs/common';
import { BookingMaintenanceService } from './booking-maintenance.service';
@Module({ providers: [BookingMaintenanceService] })
export class NotificationsModule {}
