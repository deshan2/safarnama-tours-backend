import { Controller, Get, Param, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { BookingDocumentsService } from './booking-documents.service';
@ApiTags('Booking documents') @ApiBearerAuth() @UseGuards(JwtAuthGuard) @Controller('account/bookings')
export class BookingDocumentsController {
  constructor(private readonly docs:BookingDocumentsService){}
  @Get(':id/invoice.pdf') async invoice(@CurrentUser() u:any,@Param('id') id:string,@Res() res:Response){const pdf=await this.docs.invoice(u.sub,id);res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',`attachment; filename="safarnama-invoice-${id}.pdf"`);res.send(pdf);}
  @Get(':id/itinerary.pdf') async itinerary(@CurrentUser() u:any,@Param('id') id:string,@Res() res:Response){const pdf=await this.docs.itinerary(u.sub,id);res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',`attachment; filename="safarnama-itinerary-${id}.pdf"`);res.send(pdf);}
  @Get(':id/voucher.pdf') async voucher(@CurrentUser() u:any,@Param('id') id:string,@Res() res:Response){const pdf=await this.docs.voucher(u.sub,id);res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',`attachment; filename="safarnama-voucher-${id}.pdf"`);res.send(pdf);}
}
