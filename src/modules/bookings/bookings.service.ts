import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, BookingStatus, SeatHoldStatus } from '../../generated/prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { NotificationDispatcher } from '../../integrations/notifications/notification-dispatcher.service';
import { randomBytes } from 'node:crypto';

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);
  constructor(private readonly prisma: PrismaService, private readonly notifications: NotificationDispatcher) {}
  async create(userId: string, dto: CreateBookingDto) {
    if (dto.termsAccepted !== true) throw new BadRequestException('You must accept the booking terms');
    const now = new Date();
    const result = await this.prisma.$transaction(async tx => {
      const customer=await tx.user.findFirst({where:{id:userId,status:'ACTIVE',deletedAt:null},select:{id:true}});if(!customer)throw new NotFoundException('Active customer account not found');
      const departure = await tx.departure.findFirst({ where: { id: dto.departureId, packageId: dto.packageId, status: 'SCHEDULED', deletedAt: null, startDate: { gt: now } }, include: { package: { include: { prices: { where: { validFrom: { lte: now }, validTo: { gte: now } } } } } } });
      if (!departure) throw new NotFoundException('Available departure was not found');
      if (departure.bookingDeadline && departure.bookingDeadline < now) throw new ConflictException('Booking deadline has passed');
      if(departure.package.status!=='PUBLISHED')throw new BadRequestException('This tour package is not currently bookable');
      await tx.seatHold.updateMany({ where: { departureId: departure.id, status: 'ACTIVE', expiresAt: { lte: now } }, data: { status: 'EXPIRED' } });
      const activeHolds = await tx.seatHold.aggregate({ where: { departureId: departure.id, status: 'ACTIVE', expiresAt: { gt: now } }, _sum: { quantity: true } });
      const requested = dto.travellers.length;
      const savedTravellerIds:string[]=[];
      for(const traveller of dto.travellers){
        if(traveller.travellerId){const saved=await tx.traveller.findFirst({where:{id:traveller.travellerId,userId,deletedAt:null}});if(!saved)throw new BadRequestException('A selected saved traveller does not belong to this account');savedTravellerIds.push(saved.id);}
        else if(traveller.saveToProfile!==false){const parts=traveller.passportName.trim().split(/\s+/);const firstName=parts.shift()??traveller.passportName;const lastName=parts.join(' ')||firstName;const saved=await tx.traveller.create({data:{userId,firstName,lastName,passportName:traveller.passportName,dateOfBirth:new Date(traveller.dateOfBirth),gender:traveller.gender,passportNumber:traveller.passportNumber,passportExpiry:traveller.passportExpiry?new Date(traveller.passportExpiry):undefined,phone:traveller.phone,email:traveller.email}});savedTravellerIds.push(saved.id);}
        else savedTravellerIds.push('');
      }
      const currencyCode=dto.currency.toUpperCase();
      const activeCurrency=await tx.currency.findFirst({where:{code:currencyCode,isActive:true}});
      if(!activeCurrency)throw new BadRequestException('Selected currency is not active');
      if (departure.seatsTotal - departure.seatsBooked - (activeHolds._sum.quantity ?? 0) < requested) throw new ConflictException('Not enough seats available');
      for (const traveller of dto.travellers) {
        if(new Date(traveller.dateOfBirth) >= now) throw new BadRequestException('Traveller date of birth must be in the past');
        if(departure.package.type==='INTERNATIONAL' && (!traveller.passportNumber || !traveller.passportExpiry)) throw new BadRequestException('Passport number and expiry are required for international tours');
        if (traveller.passportExpiry) {
          const minExpiry = new Date(departure.startDate); minExpiry.setMonth(minExpiry.getMonth() + 6);
          if (new Date(traveller.passportExpiry) < minExpiry) throw new BadRequestException('Every traveller passport must be valid for at least six months after departure');
        }
      }
      const activePrice = departure.package.prices.find(p => p.currency === currencyCode) ?? departure.package.prices.find(p => p.currency === departure.currency) ?? departure.package.prices.find(p => p.currency === departure.package.baseCurrency) ?? departure.package.prices[0];
      const convert=async(value:number,from:string,to:string)=>{if(from===to)return value;const direct=await tx.exchangeRate.findFirst({where:{baseCurrency:from,targetCurrency:to,effectiveAt:{lte:now}},orderBy:{effectiveAt:'desc'}});if(direct)return value*Number(direct.rate);const reverse=await tx.exchangeRate.findFirst({where:{baseCurrency:to,targetCurrency:from,effectiveAt:{lte:now}},orderBy:{effectiveAt:'desc'}});if(reverse)return value/Number(reverse.rate);throw new BadRequestException(`No exchange rate is configured from ${from} to ${to}`);};
      const adultFrom=departure.priceOverride!==null?departure.currency:(activePrice?.currency??departure.package.baseCurrency);
      const childFrom=activePrice?.currency??departure.package.baseCurrency;
      const infantFrom=activePrice?.currency??departure.package.baseCurrency;
      const rawAdult=Number(departure.priceOverride ?? activePrice?.adultPrice ?? departure.package.basePrice);
      const rawChild=Number(activePrice?.childPrice ?? rawAdult);
      const rawInfant=Number(activePrice?.infantPrice ?? 0);
      const adultPrice=await convert(rawAdult,adultFrom,currencyCode);
      const childPrice=await convert(rawChild,childFrom,currencyCode);
      const infantPrice=await convert(rawInfant,infantFrom,currencyCode);
      if (![adultPrice, childPrice, infantPrice].every(Number.isFinite) || adultPrice <= 0 || childPrice < 0 || infantPrice < 0) throw new BadRequestException('A valid package price is not configured for this departure');
      const subtotal = dto.travellers.reduce((sum, traveller) => sum + (traveller.travellerType === 'INFANT' ? infantPrice : traveller.travellerType === 'CHILD' ? childPrice : adultPrice), 0);
      const addons = dto.addonIds?.length ? await tx.packageAddon.findMany({ where: { id: { in: dto.addonIds }, isActive: true, deletedAt: null } }) : [];
      if(addons.length!==(dto.addonIds?.length??0))throw new BadRequestException('One or more selected add-ons are unavailable for this package');
      const addonPrices: Array<{item:any;price:number}> = await Promise.all(addons.map(async (item:any)=>({item,price:await convert(Number(item.price),item.currency,currencyCode)})));
      const addonTotal = addonPrices.reduce((sum, item) => sum + item.price, 0);
      let discount = 0; let couponId: string | undefined;
      if (dto.couponCode) {
        const coupon = await tx.coupon.findFirst({ where: { code: dto.couponCode.toUpperCase(), status: 'ACTIVE', validFrom: { lte: now }, validTo: { gte: now }, deletedAt: null } });
        if (!coupon) throw new BadRequestException('Coupon is invalid or expired');
        if (coupon.minAmount && subtotal + addonTotal < Number(coupon.minAmount)) throw new BadRequestException('Booking does not meet coupon minimum amount');
        if (coupon.usageLimit !== null && coupon.usageCount >= coupon.usageLimit) throw new BadRequestException('Coupon usage limit reached');
        if (coupon.perUserLimit !== null) {
          const used = await tx.couponUsage.count({ where: { couponId: coupon.id, userId } });
          if (used >= coupon.perUserLimit) throw new BadRequestException('Coupon per-customer limit reached');
        }
        discount = coupon.type === 'PERCENTAGE' ? (subtotal + addonTotal) * Number(coupon.value) / 100 : Number(coupon.value);
        if (coupon.maxDiscount) discount = Math.min(discount, Number(coupon.maxDiscount));
        discount = Math.min(discount, subtotal + addonTotal); couponId = coupon.id;
      }
      const taxRate = Number(process.env.DEFAULT_TAX_RATE ?? 0);
      if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) throw new BadRequestException('DEFAULT_TAX_RATE must be between 0 and 100');
      const tax = Math.max(0, (subtotal + addonTotal - discount) * taxRate / 100);
      const total = subtotal + addonTotal - discount + tax;
      const reference = `SFT-${Date.now().toString(36).toUpperCase()}-${randomBytes(4).toString('hex').toUpperCase()}`;
      const expiresAt = new Date(now.getTime() + 30 * 60 * 1000);
      const booking = await tx.booking.create({ data: {
        reference, userId, packageId: dto.packageId, departureId: dto.departureId, roomType: dto.roomType,
        status: BookingStatus.PENDING, subtotal: new Prisma.Decimal(subtotal + addonTotal), discountAmount: new Prisma.Decimal(discount), taxAmount: new Prisma.Decimal(tax), total: new Prisma.Decimal(total), paidAmount: new Prisma.Decimal(0), balanceAmount: new Prisma.Decimal(total), currency: currencyCode, couponId, termsAcceptedAt: now, expiresAt, specialRequests: dto.specialRequests,
        travellers: { create: dto.travellers.map((t,i) => ({ travellerId: savedTravellerIds[i] || undefined, passportName: t.passportName, dateOfBirth: new Date(t.dateOfBirth), gender: t.gender, passportNumber: t.passportNumber, passportExpiry: t.passportExpiry ? new Date(t.passportExpiry) : undefined, phone: t.phone, email: t.email, travellerType: t.travellerType ?? 'ADULT' })) },
        addons: { create: addonPrices.map(({item:a,price}) => ({ packageAddonId: a.id, type: a.type, name: a.name, quantity: 1, unitPrice: price, totalPrice: price, currency: currencyCode })) },
      } });
      await tx.seatHold.create({ data: { departureId: departure.id, userId, sessionId: booking.id, quantity: requested, status: SeatHoldStatus.ACTIVE, expiresAt } });
      if (couponId) await tx.couponUsage.create({ data: { couponId, bookingId: booking.id, userId, discount: new Prisma.Decimal(discount) } }).then(() => tx.coupon.update({ where: { id: couponId }, data: { usageCount: { increment: 1 } } }));
      await tx.bookingStatusHistory.create({ data: { bookingId: booking.id, oldStatus: null, newStatus: 'PENDING', changedById: userId, note: 'Booking created; seats held for 30 minutes' } });
      await tx.activityLog.create({data:{userId,action:'BOOKING_CREATED',module:'bookings',entityType:'Booking',entityId:booking.id,description:`Booking ${booking.reference} created`}});
      return tx.booking.findUnique({ where: { id: booking.id }, include: { package: { include: { translations: true } }, departure: true, travellers: true, addons: true, payments: true } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (result) {
      try {
        await this.notifications.notify(userId,{key:'booking-created',title:'Booking received',message:`Your booking ${result.reference} has been received and is awaiting payment.`,data:{bookingId:result.id,reference:result.reference},variables:{booking_reference:result.reference,booking_total:String(result.total),currency:result.currency},channels:['EMAIL','SMS','WHATSAPP']});
      } catch (error) {
        this.logger.warn(`Booking ${result.reference} was saved, but its notification could not be dispatched: ${error instanceof Error ? error.message : 'unknown error'}`);
      }
    }
    return result;
  }
  async mine(userId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [items,total] = await this.prisma.$transaction([this.prisma.booking.findMany({ where: { userId, deletedAt: null }, include: { package: { include: { translations: true, images: true } }, departure: true, invoice: true }, orderBy: { createdAt: 'desc' }, skip, take: limit }), this.prisma.booking.count({ where: { userId, deletedAt: null } })]);
    return { items, meta: { page, limit, total, pages: Math.ceil(total / limit) } };
  }
  async findOneForUser(userId: string, id: string) {
    const booking = await this.prisma.booking.findFirst({ where: { id, userId, deletedAt: null }, include: { package: { include: { translations: true, images: true, itinerary: true } }, departure: true, travellers: true, addons: true, payments: { select: { id: true, method: true, status: true, amount: true, currency: true, paidAt: true, transactionReference: true, createdAt: true, receipt: { select: { id: true, fileName: true, uploadedAt: true, approvedAt: true, rejectionReason: true } } } }, installments: { orderBy: { sequence: 'asc' } }, invoice: { include: { taxLines: true } }, vouchers: true, statusHistory: true } });
    if (!booking) throw new NotFoundException('Booking not found'); return booking;
  }
}
