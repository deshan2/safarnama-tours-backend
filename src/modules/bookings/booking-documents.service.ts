import { Injectable, NotFoundException } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { PrismaService } from '../../database/prisma.service';
@Injectable()
export class BookingDocumentsService {
  constructor(private readonly prisma: PrismaService) {}
  private async render(build: (doc: PDFKit.PDFDocument) => void): Promise<Buffer> {
    return new Promise((resolve,reject)=>{ const doc=new PDFDocument({size:'A4',margin:48,info:{Title:'Safarnama Tours document',Author:'Safarnama Tours'}}); const chunks:Buffer[]=[]; doc.on('data',(chunk:Buffer)=>chunks.push(chunk)); doc.on('end',()=>resolve(Buffer.concat(chunks))); doc.on('error',reject); build(doc); doc.end(); });
  }
  async invoice(userId:string,bookingId:string,admin=false) {
    const booking=await this.prisma.booking.findFirst({where:{id:bookingId,...(admin?{}:{userId}),deletedAt:null},include:{user:true,package:{include:{translations:true,destination:{include:{translations:true}}}},departure:true,travellers:true,addons:true,payments:true,invoice:{include:{taxLines:true}}}});
    if(!booking||!booking.invoice)throw new NotFoundException('Invoice is not available for this booking');
    const invoiceTitle=booking.package.translations.find(t=>t.locale===booking.user.preferredLocale)?.title ?? booking.package.translations.find(t=>t.locale==='en')?.title ?? booking.package.slug;
    return this.render(doc=>{
      doc.fontSize(22).fillColor('#002358').text('SAFARNAMA TOURS'); doc.moveDown(0.3).fontSize(10).fillColor('#576277').text(booking.invoice!.companyName); if(booking.invoice!.companyNTN)doc.text(`NTN: ${booking.invoice!.companyNTN}`);
      doc.moveDown().fontSize(18).fillColor('#0B1E38').text('INVOICE'); doc.fontSize(10).text(`Invoice: ${booking.invoice!.invoiceNumber}`).text(`Booking: ${booking.reference}`).text(`Issued: ${booking.invoice!.issuedAt?.toDateString() ?? 'Pending'}`).text(`Status: ${booking.invoice!.status}`);
      doc.moveDown().fontSize(12).fillColor('#002358').text('Billed to'); doc.fontSize(10).fillColor('#0B1E38').text(`${booking.user.firstName} ${booking.user.lastName}`).text(booking.user.email).text(booking.user.phone ?? '');
      doc.moveDown().fontSize(12).fillColor('#002358').text('Tour details'); doc.fontSize(10).fillColor('#0B1E38').text(invoiceTitle).text(`Destination: ${booking.package.destination.country}`).text(`Departure: ${booking.departure.startDate.toDateString()} – ${booking.departure.endDate.toDateString()}`);
      doc.moveDown().fontSize(12).fillColor('#002358').text('Travellers'); doc.fontSize(10).fillColor('#0B1E38'); booking.travellers.forEach((t,i)=>doc.text(`${i+1}. ${t.passportName} (${t.travellerType})`));
      doc.moveDown().fontSize(12).fillColor('#002358').text('Payment summary'); doc.fontSize(10).fillColor('#0B1E38').text(`Subtotal: ${booking.currency} ${Number(booking.subtotal).toFixed(2)}`).text(`Discount: ${booking.currency} ${Number(booking.discountAmount).toFixed(2)}`).text(`Tax: ${booking.currency} ${Number(booking.taxAmount).toFixed(2)}`); booking.invoice!.taxLines.forEach(line=>doc.text(`${line.name}: ${booking.currency} ${Number(line.taxAmount).toFixed(2)}`)); doc.text(`Total: ${booking.currency} ${Number(booking.total).toFixed(2)}`).text(`Paid: ${booking.currency} ${Number(booking.paidAmount).toFixed(2)}`).text(`Balance: ${booking.currency} ${Number(booking.balanceAmount).toFixed(2)}`);
      doc.moveDown().fontSize(8).fillColor('#576277').text('This is a computer-generated invoice. Please contact bookings@safarnamatours.pk for assistance.');
    });
  }
  async voucher(userId:string,bookingId:string,admin=false) {
    const booking=await this.prisma.booking.findFirst({where:{id:bookingId,...(admin?{}:{userId}),deletedAt:null},include:{user:true,package:{include:{translations:true,destination:{include:{translations:true}},itinerary:{orderBy:{dayNumber:'asc'}}}},departure:true,travellers:true,vouchers:true}});
    if(!booking||!['PAID','COMPLETED'].includes(booking.status)||!booking.vouchers.length)throw new NotFoundException('Travel voucher is available after full payment');
    const voucherTitle=booking.package.translations.find(t=>t.locale===booking.user.preferredLocale)?.title ?? booking.package.translations.find(t=>t.locale==='en')?.title ?? booking.package.slug;
    return this.render(doc=>{
      doc.fontSize(22).fillColor('#002358').text('SAFARNAMA TOURS'); doc.moveDown().fontSize(18).fillColor('#0B1E38').text('TRAVEL VOUCHER'); doc.fontSize(11).text(`Voucher: ${booking.vouchers[0].voucherNumber}`).text(`Booking reference: ${booking.reference}`).text(`Status: ${booking.status}`);
      doc.moveDown().fontSize(13).fillColor('#002358').text(voucherTitle); doc.fontSize(10).fillColor('#0B1E38').text(`Destination: ${booking.package.destination.country}`).text(`Departure: ${booking.departure.startDate.toDateString()}`).text(`Return: ${booking.departure.endDate.toDateString()}`).text(`Lead traveller: ${booking.travellers[0]?.passportName ?? booking.user.firstName}`);
      doc.moveDown().fontSize(12).fillColor('#002358').text('Itinerary'); doc.fontSize(10).fillColor('#0B1E38'); booking.package.itinerary.forEach(day=>doc.text(`Day ${day.dayNumber}: ${day.title} — ${day.description ?? ''}`));
      doc.moveDown().fontSize(8).fillColor('#576277').text('Please carry valid travel documents and arrive at the departure point on time.');
    });
  }
  async itinerary(userId:string,bookingId:string,admin=false){
    const booking=await this.prisma.booking.findFirst({where:{id:bookingId,...(admin?{}:{userId}),deletedAt:null},include:{user:true,package:{include:{translations:true,itinerary:{orderBy:{dayNumber:'asc'}}}},departure:true,vouchers:true}});
    if(!booking||!['PAID','COMPLETED'].includes(booking.status))throw new NotFoundException('Itinerary is available after full payment');
    const title=booking.package.translations.find(t=>t.locale===booking.user.preferredLocale)?.title ?? booking.package.translations.find(t=>t.locale==='en')?.title ?? booking.package.slug;
    return this.render(doc=>{doc.fontSize(22).fillColor('#002358').text('SAFARNAMA TOURS');doc.moveDown().fontSize(18).fillColor('#0B1E38').text('TRAVEL ITINERARY');doc.fontSize(13).text(title);doc.fontSize(10).text(`Booking: ${booking.reference}`).text(`Departure: ${booking.departure.startDate.toDateString()}`).text(`Return: ${booking.departure.endDate.toDateString()}`);doc.moveDown().fontSize(12).fillColor('#002358').text('Day-by-day plan');doc.fontSize(10).fillColor('#0B1E38');booking.package.itinerary.forEach(day=>{doc.moveDown(0.5).fontSize(11).text(`Day ${day.dayNumber}: ${day.title}`);if(day.description)doc.fontSize(9).text(day.description);});});
  }

}
