import { Body, Controller, Get, Param, Patch, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { RolesGuard } from '../../common/guards/roles.guard';
import { RequirePermissions } from '../../common/decorators/roles.decorator';
import { BookingDocumentsService } from './booking-documents.service';
import { IsBoolean, IsOptional, IsString, MinLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AdminBookingsService } from './admin-bookings.service';
import { AdminCreateBookingDto } from './dto/admin-create-booking.dto';
class StatusDto { @IsString() status!: string; @IsOptional() @IsString() note?: string; }
class NoteDto { @IsString() @MinLength(2) content!: string; @IsOptional() @IsBoolean() isPrivate?: boolean; }
class CancellationReviewDto { @IsBoolean() approved!: boolean; @IsOptional() @IsString() notes?: string; }
class CancellationDto { @IsString() @MinLength(5) reason!: string; }
@ApiTags('Admin bookings') @ApiBearerAuth() @UseGuards(JwtAuthGuard) @Controller()
export class AdminBookingsController {
  constructor(private readonly bookings: AdminBookingsService, private readonly documents: BookingDocumentsService) {}
  @Post('admin/bookings') create(@CurrentUser() u:any,@Body() dto:AdminCreateBookingDto){return this.bookings.createManual(u,dto.userId,dto.booking);}
  @Get('admin/bookings/:id/invoice.pdf') @UseGuards(RolesGuard) @RequirePermissions('bookings.view') async adminInvoice(@Param('id') id:string,@Res() res:Response){const pdf=await this.documents.invoice('',id,true);res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',`attachment; filename="safarnama-invoice-${id}.pdf"`);res.send(pdf);}
  @Get('admin/bookings/:id/voucher.pdf') @UseGuards(RolesGuard) @RequirePermissions('bookings.view') async adminVoucher(@Param('id') id:string,@Res() res:Response){const pdf=await this.documents.voucher('',id,true);res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',`attachment; filename="safarnama-voucher-${id}.pdf"`);res.send(pdf);}
  @Get('admin/bookings/:id/itinerary.pdf') @UseGuards(RolesGuard) @RequirePermissions('bookings.view') async adminItinerary(@Param('id') id:string,@Res() res:Response){const pdf=await this.documents.itinerary('',id,true);res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',`attachment; filename="safarnama-itinerary-${id}.pdf"`);res.send(pdf);}

  @Patch('admin/bookings/:id/travellers/:travellerId') updateTraveller(@CurrentUser() u:any,@Param('id') id:string,@Param('travellerId') travellerId:string,@Body() body:any){return this.bookings.updateTraveller(u,id,travellerId,body);}
  @UseGuards(RolesGuard) @RequirePermissions('bookings.export') @Get('admin/bookings/export.csv') async exportCsv(@CurrentUser() u:any,@Query() q:any,@Res() res:Response){const csv=await this.bookings.exportCsv(u,q);res.setHeader('Content-Type','text/csv; charset=utf-8');res.setHeader('Content-Disposition','attachment; filename="safarnama-bookings.csv"');res.send(csv);}
  @UseGuards(RolesGuard) @RequirePermissions('bookings.export') @Get('admin/bookings/export.xlsx') async exportExcel(@CurrentUser() u:any,@Query() q:any,@Res() res:Response){const file=await this.bookings.exportExcel(u,q);res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');res.setHeader('Content-Disposition','attachment; filename="safarnama-bookings.xlsx"');res.send(file);}
  @Get('admin/bookings') list(@CurrentUser() u:any,@Query() q:any){return this.bookings.list(u,q);}
  @Get('admin/bookings/:id') findOne(@CurrentUser() u:any,@Param('id') id:string){return this.bookings.findOne(u,id);}
  @Patch('admin/bookings/:id/status') status(@CurrentUser() u:any,@Param('id') id:string,@Body() dto:StatusDto){return this.bookings.changeStatus(u,id,dto.status,dto.note);}
  @Post('admin/bookings/:id/notes') note(@CurrentUser() u:any,@Param('id') id:string,@Body() dto:NoteDto){return this.bookings.addNote(u,id,dto.content,dto.isPrivate!==false);}
  @Post('account/bookings/:id/cancellation') cancellation(@CurrentUser() u:any,@Param('id') id:string,@Body() dto:CancellationDto){return this.bookings.requestCancellation(u.sub,id,dto.reason);}
  @Patch('admin/cancellations/:id/review') reviewCancellation(@CurrentUser() u:any,@Param('id') id:string,@Body() dto:CancellationReviewDto){return this.bookings.reviewCancellation(u,id,dto.approved,dto.notes);}
}
