import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { AdminBookingsController } from './admin-bookings.controller';
import { AdminBookingsService } from './admin-bookings.service';
import { BookingDocumentsController } from './booking-documents.controller';
import { BookingDocumentsService } from './booking-documents.service';

@Module({
  imports: [JwtModule],
  controllers: [
    BookingsController,
    AdminBookingsController,
    BookingDocumentsController,
  ],
  providers: [
    BookingsService,
    AdminBookingsService,
    BookingDocumentsService,
  ],
  exports: [BookingsService],
})
export class BookingModule {}