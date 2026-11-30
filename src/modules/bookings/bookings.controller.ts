import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CreateBookingDto } from './dto/create-booking.dto';
import { BookingsService } from './bookings.service';
@ApiTags('Bookings') @ApiBearerAuth() @UseGuards(JwtAuthGuard) @Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}
  @Post() create(@CurrentUser() user: any, @Body() dto: CreateBookingDto) { return this.bookings.create(user.sub, dto); }
  @Get('mine') mine(@CurrentUser() user: any, @Query('page') page = '1', @Query('limit') limit = '20') { return this.bookings.mine(user.sub, Math.max(1, Number(page)), Math.min(100, Math.max(1, Number(limit)))); }
  @Get(':id') findOne(@CurrentUser() user: any, @Param('id') id: string) { return this.bookings.findOneForUser(user.sub, id); }
}
