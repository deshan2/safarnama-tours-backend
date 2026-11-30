import { Controller, Get, NotFoundException, Param, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import PDFDocument from 'pdfkit';
import { Response } from 'express';
import { PrismaService } from '../../database/prisma.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('Payment receipts')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('account/payments')
export class PaymentDocumentsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get(':paymentId/receipt.pdf')
  async receipt(@CurrentUser() user: any, @Param('paymentId') paymentId: string, @Res() response: Response) {
    const payment = await this.prisma.payment.findFirst({
      where: { id: paymentId, booking: { userId: user.sub }, status: 'COMPLETED' },
      include: { booking: { include: { user: true, package: { include: { translations: true } } } } },
    });
    if (!payment) throw new NotFoundException('Completed payment receipt not found');

    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader('Content-Disposition', `attachment; filename="safarnama-payment-${payment.id}.pdf"`);
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    doc.pipe(response);
    doc.fontSize(22).fillColor('#002358').text('SAFARNAMA TOURS');
    doc.moveDown().fontSize(18).fillColor('#0B1E38').text('PAYMENT RECEIPT');
    doc.moveDown().fontSize(10).text(`Receipt ID: ${payment.id}`)
      .text(`Booking reference: ${payment.booking.reference}`)
      .text(`Payment date: ${payment.paidAt?.toDateString() ?? 'Not recorded'}`)
      .text(`Customer: ${payment.booking.user.firstName} ${payment.booking.user.lastName}`)
      .text(`Tour: ${payment.booking.package.translations[0]?.title ?? payment.booking.package.slug}`)
      .text(`Payment method: ${payment.method}`)
      .text(`Transaction reference: ${payment.transactionReference ?? payment.gatewayReference ?? 'N/A'}`);
    doc.moveDown().fontSize(14).fillColor('#002358').text(`Amount received: ${payment.currency} ${Number(payment.amount).toFixed(2)}`);
    doc.moveDown().fontSize(8).fillColor('#576277').text('This is a computer-generated payment receipt.');
    doc.end();
  }
}
