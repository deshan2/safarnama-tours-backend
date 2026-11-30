import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { CustomerPortalController } from './customer-portal.controller';
import { CustomerPortalService } from './customer-portal.service';
import { BookingModule } from '../bookings/bookings.module';

@Module({
  imports: [JwtModule, BookingModule],
  controllers: [CustomerPortalController],
  providers: [CustomerPortalService],
})
export class CustomerPortalModule {}