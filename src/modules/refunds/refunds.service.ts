import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { NotificationDispatcher } from '../../integrations/notifications/notification-dispatcher.service';
@Injectable()
export class RefundsService {
  constructor(private readonly prisma: PrismaService, private readonly notifications: NotificationDispatcher) {}
  async request(userId: string, paymentId: string, amount: number, reason: string) {
    return this.prisma.$transaction(async tx => {
      const payment = await tx.payment.findFirst({ where: { id: paymentId, booking: { userId }, status: { in: ['COMPLETED','PARTIALLY_REFUNDED'] } }, include: { refunds: true } });
      if (!payment) throw new NotFoundException('Completed payment not found');
      const alreadyReserved = payment.refunds.filter(r => ['REQUESTED','APPROVED','PROCESSING','COMPLETED'].includes(r.status)).reduce((n,r) => n + Number(r.amount), 0);
      if (!Number.isFinite(amount) || amount <= 0 || !reason?.trim() || amount > Number(payment.amount) - alreadyReserved) throw new BadRequestException('Refund amount exceeds refundable payment balance');
      return tx.refund.create({ data: { paymentId, amount: new Prisma.Decimal(amount), currency: payment.currency, reason: reason.trim(), status: 'REQUESTED' } });
    });
  }
  async decide(refundId: string, actorId: string, approved: boolean, reason?: string) {
    const refund = await this.prisma.refund.findUnique({ where: { id: refundId }, include: { payment: { include: { booking: true } } } });
    if (!refund) throw new NotFoundException('Refund request not found');
    if (refund.status !== 'REQUESTED') throw new BadRequestException('Only requested refunds can be reviewed');
    const updated=await this.prisma.refund.update({ where: { id: refundId }, data: approved?{status:'APPROVED',processedById:actorId,reference:reason}:{status:'REJECTED',processedById:actorId,processedAt:new Date(),reference:reason??'Rejected by Accounts'} });
    await this.prisma.activityLog.create({data:{userId:actorId,action:approved?'REFUND_APPROVED':'REFUND_REJECTED',module:'payments_refunds',entityType:'Refund',entityId:refundId,description:`Refund ${approved?'approved':'rejected'}`}});
    await this.notifications.notify(refund.payment.booking.userId,{key:'refund-status',title:approved?'Refund approved':'Refund request update',message:approved?'Your refund request has been approved and is awaiting settlement.':'Your refund request was not approved. Please contact support if you need help.',data:{refundId,bookingId:refund.payment.bookingId},variables:{booking_reference:refund.payment.booking.reference,refund_amount:String(refund.amount),currency:refund.currency},channels:['EMAIL','SMS','WHATSAPP']});
    return updated;
  }
  async complete(refundId: string, actorId: string, externalReference: string) {
    if (!externalReference?.trim()) throw new BadRequestException('External bank/gateway refund reference is required');
    const refund = await this.prisma.refund.findUnique({ where: { id: refundId }, include: { payment: { include: { booking: true, refunds: true } } } });
    if (!refund) throw new NotFoundException('Refund request not found');
    if (!['APPROVED','PROCESSING'].includes(refund.status)) throw new BadRequestException('Refund must be approved before settlement');
    const updated=await this.prisma.$transaction(async tx => {
      const fresh=await tx.refund.findUnique({where:{id:refundId},include:{payment:{include:{booking:true,refunds:true}}}});
      if(!fresh)throw new NotFoundException('Refund request not found');
      if(!['APPROVED','PROCESSING'].includes(fresh.status))throw new BadRequestException('Refund must be approved before settlement');
      const completed=await tx.refund.update({ where: { id: refundId }, data: { status: 'COMPLETED', processedById: actorId, processedAt: new Date(), reference: externalReference.trim() } });
      const completedTotal=fresh.payment.refunds.filter(r=>r.id!==refundId&&r.status==='COMPLETED').reduce((n,r)=>n+Number(r.amount),0)+Number(fresh.amount);
      const fullRefund=completedTotal>=Number(fresh.payment.amount);
      await tx.payment.update({where:{id:fresh.paymentId},data:{status:fullRefund?'REFUNDED':'PARTIALLY_REFUNDED'}});
      const booking=fresh.payment.booking;const bookingPaid=Math.max(0,Number(booking.paidAmount)-Number(fresh.amount));const bookingBalance=Math.max(0,Number(booking.total)-bookingPaid);
      await tx.booking.update({where:{id:booking.id},data:{paidAmount:bookingPaid,balanceAmount:bookingBalance,...(booking.status==='PAID'&&bookingBalance>0?{status:'CONFIRMED'}:{})}});
      await tx.activityLog.create({data:{userId:actorId,action:'REFUND_COMPLETED',module:'payments_refunds',entityType:'Refund',entityId:refundId,description:`Refund settled using external reference ${externalReference}`}});
      return completed;
    });
    await this.notifications.notify(refund.payment.booking.userId,{key:'refund-settled',title:'Refund settled',message:`Your refund for booking ${refund.payment.booking.reference} has been settled.`,data:{refundId,bookingId:refund.payment.bookingId},variables:{booking_reference:refund.payment.booking.reference,refund_amount:String(refund.amount),currency:refund.currency},channels:['EMAIL','SMS','WHATSAPP']});
    return updated;
  }
  async list(user: any, query: any) {
    const isSuper = user.roles?.includes('Super Admin');
    if (!isSuper && !user.permissions?.includes('payments_refunds.view')) throw new ForbiddenException('Missing payments_refunds.view permission');
    return this.prisma.refund.findMany({ where: query.status ? { status: query.status } : {}, include: { payment: { include: { booking: { include: { user: { select: { firstName: true, lastName: true, email: true } } } } } }, processedBy: { select: { firstName: true, lastName: true } } }, orderBy: { requestedAt: 'desc' }, take: 100 });
  }
}
