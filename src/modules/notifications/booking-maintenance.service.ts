import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../database/prisma.service';
import { NotificationDispatcher } from '../../integrations/notifications/notification-dispatcher.service';
@Injectable()
export class BookingMaintenanceService {
  private readonly logger=new Logger(BookingMaintenanceService.name);
  constructor(private readonly prisma:PrismaService,private readonly notifications:NotificationDispatcher){}
  @Cron('0 * * * * *')
  async expireCheckoutHolds(){
    const expired=await this.prisma.booking.findMany({where:{status:'PENDING',expiresAt:{lte:new Date()},deletedAt:null},select:{id:true,userId:true,departureId:true,reference:true}});
    for(const booking of expired){
      await this.prisma.$transaction(async tx=>{
        const changed=await tx.booking.updateMany({where:{id:booking.id,status:'PENDING'},data:{status:'CANCELLED',cancelledAt:new Date()}});
        if(changed.count){await tx.seatHold.updateMany({where:{departureId:booking.departureId,userId:booking.userId,sessionId:booking.id,status:'ACTIVE'},data:{status:'EXPIRED'}});await tx.bookingStatusHistory.create({data:{bookingId:booking.id,oldStatus:'PENDING',newStatus:'CANCELLED',note:'Checkout hold expired after 30 minutes'}});}
      });
    }
  }
  @Cron('0 0 8 * * *',{timeZone:'Asia/Karachi'})
  async sendDailyReminders(){
    const now=new Date();
    for(const days of [14,7,3]){
      const from=new Date(now);from.setHours(0,0,0,0);from.setDate(from.getDate()+days);
      const to=new Date(from);to.setDate(to.getDate()+1);
      const installments=await this.prisma.paymentInstallment.findMany({where:{status:'PENDING',dueDate:{gte:from,lt:to}},include:{booking:{include:{user:true}}}});
      for(const installment of installments){
        const key=`installment-${installment.id}-${days}d`;
        const sent=await this.prisma.notification.findFirst({where:{userId:installment.booking.userId,createdAt:{gte:new Date(now.getFullYear(),now.getMonth(),now.getDate())},data:{path:['installmentId'],equals:installment.id}}});if(sent)continue;
        const amount=`${installment.currency} ${Number(installment.amount).toFixed(2)}`;
        await this.notifications.notify(installment.booking.userId,{key:'payment-reminder',title:'Upcoming payment due',message:`Your ${amount} instalment is due in ${days} days.`,data:{bookingId:installment.bookingId,installmentId:installment.id},variables:{booking_reference:installment.booking.reference,amount:String(Number(installment.amount).toFixed(2)),currency:installment.currency,days},channels:['EMAIL','SMS','WHATSAPP']});
      }
    }
    for(const days of [14,7,3]){
      const from=new Date(now);from.setHours(0,0,0,0);from.setDate(from.getDate()+days);const to=new Date(from);to.setDate(to.getDate()+1);
      const dueBookings=await this.prisma.booking.findMany({where:{status:'CONFIRMED',balanceAmount:{gt:0},deletedAt:null,installments:{none:{}},OR:[{departure:{bookingDeadline:{gte:from,lt:to}}},{departure:{bookingDeadline:null,startDate:{gte:from,lt:to}}}]},include:{user:true,departure:true,package:{include:{translations:true}}},take:200});
      for(const booking of dueBookings){const sent=await this.prisma.notification.findFirst({where:{userId:booking.userId,createdAt:{gte:new Date(now.getFullYear(),now.getMonth(),now.getDate())},data:{path:['bookingId'],equals:booking.id}}});if(sent)continue;await this.notifications.notify(booking.userId,{key:'booking-balance-reminder',title:'Outstanding booking balance',message:`Your remaining balance for ${booking.reference} is due in ${days} days.`,data:{bookingId:booking.id},variables:{booking_reference:booking.reference,amount:String(Number(booking.balanceAmount).toFixed(2)),currency:booking.currency,days,due_date:(booking.departure.bookingDeadline??booking.departure.startDate).toDateString()},channels:['EMAIL','SMS','WHATSAPP']});}
    }
    const departureFrom=new Date(now);departureFrom.setHours(0,0,0,0);departureFrom.setDate(departureFrom.getDate()+3);const departureTo=new Date(departureFrom);departureTo.setDate(departureTo.getDate()+1);
    const upcoming=await this.prisma.booking.findMany({where:{status:{in:['CONFIRMED','PAID']},departure:{startDate:{gte:departureFrom,lt:departureTo}}},include:{user:true,package:{include:{translations:true}},departure:true}});
    for(const booking of upcoming){const sent=await this.prisma.notification.findFirst({where:{userId:booking.userId,createdAt:{gte:new Date(now.getFullYear(),now.getMonth(),now.getDate())},data:{path:['bookingId'],equals:booking.id}}});if(sent)continue;await this.notifications.notify(booking.userId,{key:'departure-reminder',title:'Upcoming departure',message:`Your trip departs in 3 days (${booking.reference}).`,data:{bookingId:booking.id},variables:{package_title:booking.package.translations[0]?.title ?? booking.package.slug,booking_reference:booking.reference,departure_date:booking.departure.startDate.toDateString()},channels:['EMAIL','SMS','WHATSAPP']});}
    const todayStart=new Date(now.getFullYear(),now.getMonth(),now.getDate());
    const completed=await this.prisma.booking.findMany({where:{status:{in:['PAID','CONFIRMED']},departure:{endDate:{lt:todayStart}}},include:{user:true,package:{include:{translations:true}}},take:200});
    for(const booking of completed){await this.prisma.$transaction(async tx=>{const changed=await tx.booking.updateMany({where:{id:booking.id,status:{in:['PAID','CONFIRMED']}},data:{status:'COMPLETED',completedAt:new Date()}});if(changed.count)await tx.bookingStatusHistory.create({data:{bookingId:booking.id,oldStatus:booking.status,newStatus:'COMPLETED',note:'Trip completed based on departure end date'}});});}
    const reviewFrom=new Date(todayStart);reviewFrom.setDate(reviewFrom.getDate()-3);const reviewTo=new Date(todayStart);reviewTo.setDate(reviewTo.getDate()-2);
    const reviewBookings=await this.prisma.booking.findMany({where:{status:'COMPLETED',departure:{endDate:{gte:reviewFrom,lt:reviewTo}}},include:{user:true,package:{include:{translations:true}}},take:200});
    for(const booking of reviewBookings){const sent=await this.prisma.notification.findFirst({where:{userId:booking.userId,data:{path:['bookingId'],equals:booking.id},message:'Your trip is complete. Sign in to share your review.'}});if(!sent)await this.notifications.notify(booking.userId,{key:'review-request',title:'Share your travel review',message:'Your trip is complete. Sign in to share your review.',data:{bookingId:booking.id},variables:{package_title:booking.package.translations[0]?.title ?? booking.package.slug},channels:['EMAIL','SMS','WHATSAPP']});}
  }
}
