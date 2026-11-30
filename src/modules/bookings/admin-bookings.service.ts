import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { BookingsService } from './bookings.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { NotificationDispatcher } from '../../integrations/notifications/notification-dispatcher.service';
import ExcelJS from 'exceljs';
@Injectable()
export class AdminBookingsService {
  constructor(private readonly prisma: PrismaService, private readonly bookingWorkflow: BookingsService, private readonly notifications:NotificationDispatcher) {}
  private assert(user: any, action: string) { if (user.roles?.includes('Super Admin')) return; if (!user.permissions?.includes(`bookings.${action}`)) throw new ForbiddenException(`Missing bookings.${action} permission`); }
  async createManual(user:any,userId:string,dto:CreateBookingDto){this.assert(user,'create');if(!dto.termsAccepted)throw new BadRequestException('Customer terms acceptance must be recorded');const customer=await this.prisma.user.findFirst({where:{id:userId,status:'ACTIVE',deletedAt:null}});if(!customer)throw new NotFoundException('Active customer not found');return this.bookingWorkflow.create(userId,dto);}
  async updateTraveller(user:any,bookingId:string,travellerId:string,data:any){this.assert(user,'update');const exists=await this.prisma.bookingTraveller.findFirst({where:{id:travellerId,bookingId}});if(!exists)throw new NotFoundException('Booking traveller not found');const allowed=['passportName','dateOfBirth','gender','passportNumber','passportExpiry','cnic','phone','email','travellerType'];const patch:any={};for(const key of allowed)if(data[key]!==undefined)patch[key]=data[key];if(patch.dateOfBirth)patch.dateOfBirth=new Date(patch.dateOfBirth);if(patch.passportExpiry)patch.passportExpiry=new Date(patch.passportExpiry);return this.prisma.bookingTraveller.update({where:{id:travellerId},data:patch});}
  private async exportRows(user:any,query:any){this.assert(user,'export');const rows:any[]=[];let page=1;let pages=1;do{const result=await this.list(user,{...query,page,limit:100});rows.push(...result.items);pages=result.meta.pages;page++;}while(page<=pages&&rows.length<5000);return rows.map(b=>({reference:b.reference,customer:`${b.user?.firstName??''} ${b.user?.lastName??''}`.trim(),email:b.user?.email??'',package:b.package?.translations?.[0]?.title??b.package?.slug??'',departure:b.departure?.startDate?.toISOString?.()??String(b.departure?.startDate??''),status:b.status,total:Number(b.totalAmount??0),paid:Number(b.paidAmount??0),currency:b.currency,createdAt:b.createdAt?.toISOString?.()??String(b.createdAt??'')}));}
  private spreadsheetText(value: unknown): string {
    const text = String(value ?? '');
    return /^[\u0000-\u0020]*[=+\-@]/.test(text) ? `'${text}` : text;
  }

  private csvCell(value: unknown): string {
    return `"${this.spreadsheetText(value).replace(/"/g, '""')}"`;
  }

  async exportCsv(user: any, query: any) {
    const rows = await this.exportRows(user, query);
    const columns = ['reference', 'customer', 'email', 'package', 'departure', 'status', 'total', 'paid', 'currency', 'createdAt'];

    return [
      columns.map(column => this.csvCell(column)).join(','),
      ...rows.map(row => columns.map(key => this.csvCell((row as any)[key])).join(',')),
    ].join('\r\n');
  }

  async exportExcel(user: any, query: any) {
    const rows = await this.exportRows(user, query);
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Safarnama Tours';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Bookings');
    sheet.columns = [
      { header: 'Reference', key: 'reference', width: 22 },
      { header: 'Customer', key: 'customer', width: 24 },
      { header: 'Email', key: 'email', width: 30 },
      { header: 'Package', key: 'package', width: 32 },
      { header: 'Departure', key: 'departure', width: 22 },
      { header: 'Status', key: 'status', width: 18 },
      { header: 'Total', key: 'total', width: 15 },
      { header: 'Paid', key: 'paid', width: 15 },
      { header: 'Currency', key: 'currency', width: 12 },
      { header: 'Created', key: 'createdAt', width: 22 },
    ];

    const textFields = ['reference', 'customer', 'email', 'package', 'departure', 'status', 'currency', 'createdAt'];

    rows.forEach(row => {
      const safeRow = { ...row } as any;
      for (const field of textFields) {
        safeRow[field] = this.spreadsheetText(safeRow[field]);
      }
      sheet.addRow(safeRow);
    });

    sheet.getRow(1).font = { bold: true };
    sheet.views = [{ state: 'frozen', ySplit: 1 }];

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }
  async list(user: any, query: any) {
    this.assert(user,'view'); const page = Math.max(1,Number(query.page ?? 1)), limit = Math.min(100,Math.max(1,Number(query.limit ?? 20))), skip=(page-1)*limit;
    const where: any = { deletedAt: null }; if (query.status) where.status=query.status; if (query.search) where.OR=[{reference:{contains:String(query.search),mode:'insensitive'}},{user:{email:{contains:String(query.search),mode:'insensitive'}}}];
    const [items,total]=await this.prisma.$transaction([this.prisma.booking.findMany({where,include:{user:{select:{id:true,firstName:true,lastName:true,email:true,phone:true}},package:{include:{translations:true}},departure:true,travellers:true,addons:true,payments:true,invoice:true,statusHistory:true,cancellationRequests:true},orderBy:{createdAt:'desc'},skip,take:limit}),this.prisma.booking.count({where})]);
    return {items,meta:{page,limit,total,pages:Math.ceil(total/limit)}};
  }
  async findOne(user:any,id:string) { this.assert(user,'view'); const item=await this.prisma.booking.findFirst({where:{id,deletedAt:null},include:{user:{select:{id:true,firstName:true,lastName:true,email:true,phone:true}},package:{include:{translations:true,images:true,itinerary:true}},departure:true,travellers:true,addons:true,payments:{include:{receipt:true,refunds:true}},invoice:{include:{taxLines:true}},vouchers:true,statusHistory:true,notes:{include:{author:{select:{firstName:true,lastName:true}}}},cancellationRequests:true}}); if(!item)throw new NotFoundException('Booking not found'); return item; }
  async changeStatus(user:any,id:string,status:string,note?:string) {
    this.assert(user,'update'); const allowed=['CONFIRMED','CANCELLED','COMPLETED']; if(!allowed.includes(status))throw new BadRequestException('This status can only be changed by the payment workflow or an allowed admin transition');
    return this.prisma.$transaction(async tx=>{ const booking=await tx.booking.findFirst({where:{id,deletedAt:null}}); if(!booking)throw new NotFoundException('Booking not found');
      const transitions:Record<string,string[]>={PENDING:['CONFIRMED','CANCELLED'],CONFIRMED:['CANCELLED','COMPLETED'],PAID:['COMPLETED'],COMPLETED:[],CANCELLED:[]};
      if(!transitions[booking.status]?.includes(status))throw new BadRequestException(`Cannot change booking from ${booking.status} to ${status}`);
      if(status==='CONFIRMED' && Number(booking.paidAmount)<=0)throw new BadRequestException('A booking cannot be confirmed without a recorded payment');
      const claimed = await tx.booking.updateMany({
        where: { id, status: booking.status, deletedAt: null },
        data: {
          status: status as any,
          ...(status === 'CONFIRMED' ? { confirmedAt: new Date() } : {}),
          ...(status === 'CANCELLED' ? { cancelledAt: new Date() } : {}),
          ...(status === 'COMPLETED' ? { completedAt: new Date() } : {}),
        },
      });
      if (claimed.count !== 1) throw new BadRequestException('Booking status has changed. Refresh and try again');
      const updated = await tx.booking.findUniqueOrThrow({ where: { id } });
      await tx.bookingStatusHistory.create({data:{bookingId:id,oldStatus:booking.status,newStatus:status as any,changedById:user.sub,note}});
      if(status==='CANCELLED') { await tx.seatHold.updateMany({where:{departureId:booking.departureId,userId:booking.userId,sessionId:booking.id,status:'ACTIVE'},data:{status:'RELEASED'}}); if(['CONFIRMED','PAID'].includes(booking.status)){const count=await tx.bookingTraveller.count({where:{bookingId:id}});if(count)await tx.departure.update({where:{id:booking.departureId},data:{seatsBooked:{decrement:count}}});} }
      await tx.activityLog.create({data:{userId:user.sub,action:'BOOKING_STATUS_CHANGED',module:'bookings',entityType:'Booking',entityId:id,description:`Booking status changed to ${status}`}});
      return updated;
    });
  }
  async addNote(user:any,id:string,content:string,isPrivate=true) { this.assert(user,'update'); if(!content?.trim())throw new BadRequestException('Note content is required'); await this.findOne(user,id); return this.prisma.bookingNote.create({data:{bookingId:id,authorId:user.sub,content:content.trim(),isPrivate}}); }
  async requestCancellation(userId:string,id:string,reason:string) { const booking=await this.prisma.booking.findFirst({where:{id,userId,deletedAt:null}}); if(!booking)throw new NotFoundException('Booking not found'); if(!['PENDING','CONFIRMED','PAID'].includes(booking.status))throw new BadRequestException('This booking cannot be cancelled');const existing=await this.prisma.bookingCancellationRequest.findFirst({where:{bookingId:id,status:{in:['REQUESTED','UNDER_REVIEW']}}});if(existing)throw new BadRequestException('A cancellation request is already pending review'); return this.prisma.bookingCancellationRequest.create({data:{bookingId:id,reason:reason.trim()}}); }
  async reviewCancellation(user:any,id:string,approved:boolean,notes?:string) {
    this.assert(user,'update');
    const request=await this.prisma.bookingCancellationRequest.findUnique({where:{id},include:{booking:true}});
    if(!request)throw new NotFoundException('Cancellation request not found');
    if(!['REQUESTED','UNDER_REVIEW'].includes(request.status))throw new BadRequestException('Cancellation request already reviewed');
    const result=await this.prisma.$transaction(async tx=>{
      const claimed = await tx.bookingCancellationRequest.updateMany({
        where: { id, status: { in: ['REQUESTED', 'UNDER_REVIEW'] } },
        data: { status: approved ? 'APPROVED' : 'REJECTED', reviewedAt: new Date(), reviewedById: user.sub, reviewNotes: notes },
      });
      if (claimed.count !== 1) throw new BadRequestException('Cancellation request has already been reviewed');
      const updated = await tx.bookingCancellationRequest.findUniqueOrThrow({ where: { id } });
      if(approved){const booking=request.booking;await tx.booking.update({where:{id:booking.id},data:{status:'CANCELLED',cancelledAt:new Date()}});await tx.bookingStatusHistory.create({data:{bookingId:booking.id,oldStatus:booking.status,newStatus:'CANCELLED',changedById:user.sub,note:'Cancellation request approved'}});await tx.seatHold.updateMany({where:{departureId:booking.departureId,userId:booking.userId,sessionId:booking.id,status:'ACTIVE'},data:{status:'RELEASED'}});if(['CONFIRMED','PAID'].includes(booking.status)){const count=await tx.bookingTraveller.count({where:{bookingId:booking.id}});if(count)await tx.departure.update({where:{id:booking.departureId},data:{seatsBooked:{decrement:count}}});}}
      await tx.activityLog.create({data:{userId:user.sub,action:approved?'CANCELLATION_APPROVED':'CANCELLATION_REJECTED',module:'bookings',entityType:'BookingCancellationRequest',entityId:id,description:`Cancellation request ${approved?'approved':'rejected'}`}});
      return updated;
    });
    await this.notifications.notify(request.booking.userId,{key:'cancellation-status',title:approved?'Cancellation approved':'Cancellation update',message:approved?`Your cancellation request for ${request.booking.reference} has been approved. Refunds are handled separately.`:`Your cancellation request for ${request.booking.reference} was not approved.`,data:{bookingId:request.bookingId,cancellationRequestId:id},variables:{booking_reference:request.booking.reference},channels:['EMAIL','SMS','WHATSAPP']});
    return result;
  }

}
