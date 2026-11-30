import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { jazzCashSecureHash, verifySafepaySignature } from './payment-gateway.util';
import { PrismaService } from '../../database/prisma.service';
import { NotificationDispatcher } from '../../integrations/notifications/notification-dispatcher.service';

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService, private readonly notifications: NotificationDispatcher) {}




  async initiateJazzCashCheckout(userId:string,bookingId:string,amount:number,installmentId?:string){
    const merchantId=this.config.get<string>('JAZZCASH_MERCHANT_ID'),password=this.config.get<string>('JAZZCASH_PASSWORD'),secret=this.config.get<string>('JAZZCASH_INTEGRITY_SALT');
    if(!merchantId||!password||!secret)throw new BadRequestException('JazzCash merchant credentials are not configured');
    const booking=await this.prisma.booking.findFirst({where:{id:bookingId,userId,deletedAt:null},include:{user:true}});if(!booking)throw new NotFoundException('Booking not found');
    if(booking.currency!=='PKR')throw new BadRequestException('JazzCash mobile account payments are PKR only');
    if(!['PENDING','CONFIRMED'].includes(booking.status)||(booking.status==='PENDING'&&booking.expiresAt&&booking.expiresAt<=new Date()))throw new BadRequestException('Booking is not payable or its checkout hold expired');
    if(!Number.isFinite(amount)||amount<=0||amount>Number(booking.balanceAmount))throw new BadRequestException('Payment amount exceeds outstanding balance');
    const depositPercent=Number(process.env.MIN_BOOKING_DEPOSIT_PERCENT??30);if(Number(booking.paidAmount)===0&&amount<Number(booking.total)*depositPercent/100)throw new BadRequestException(`Initial payment must be at least ${depositPercent}% of the booking total`);
    const txnRef=`SFT${String(Date.now()).slice(-10)}${randomBytes(3).toString('hex').toUpperCase()}`;
    const now=new Date();const fmt=(date:Date)=>`${date.getFullYear()}${String(date.getMonth()+1).padStart(2,'0')}${String(date.getDate()).padStart(2,'0')}${String(date.getHours()).padStart(2,'0')}${String(date.getMinutes()).padStart(2,'0')}${String(date.getSeconds()).padStart(2,'0')}`;
    const fields:Record<string,string>={pp_Version:'1.1',pp_TxnType:'MWALLET',pp_Language:'EN',pp_MerchantID:merchantId,pp_Password:password,pp_BankID:'TBANK',pp_ProductID:'RETL',pp_TxnRefNo:txnRef,pp_Amount:String(Math.round(amount*100)),pp_TxnCurrency:'PKR',pp_TxnDateTime:fmt(now),pp_BillReference:booking.reference.slice(0,20),pp_Description:`Safarnama booking ${booking.reference}`.replace(/[<>*=%/:'"{}|]/g,' ').slice(0,200),pp_TxnExpiryDateTime:fmt(new Date(now.getTime()+30*60*1000)),pp_ReturnURL:this.config.getOrThrow<string>('JAZZCASH_RETURN_URL')};
    const payment=await this.prisma.$transaction(async tx=>{
      if(installmentId){const installment=await tx.paymentInstallment.findFirst({where:{id:installmentId,bookingId,status:'PENDING',paymentId:null}});if(!installment||Math.abs(Number(installment.amount)-amount)>0.01)throw new BadRequestException('Instalment not found or amount does not match');}
      const created=await tx.payment.create({data:{bookingId,method:'JAZZCASH',status:'PROCESSING',amount,currency:'PKR',gatewayName:'JAZZCASH',gatewayReference:txnRef}});
      fields.ppmpf_1=created.id;fields.ppmpf_2=booking.id;fields.pp_SecureHash=jazzCashSecureHash(fields,secret);
      if(installmentId)await tx.paymentInstallment.update({where:{id:installmentId},data:{paymentId:created.id}});
      return created;
    },{isolationLevel:'Serializable' as any});
    return {paymentId:payment.id,gatewayUrl:this.config.get<string>('JAZZCASH_PAYMENT_URL','https://sandbox.jazzcash.com.pk/CustomerPortal/transactionmanagement/merchantform/'),method:'POST',fields};
  }

  async jazzCashReturn(fields:Record<string,any>){
    const secret=this.config.get<string>('JAZZCASH_INTEGRITY_SALT');if(!secret)throw new BadRequestException('JazzCash integrity salt is not configured');
    const received=String(fields.pp_SecureHash??'').toUpperCase();const expected=jazzCashSecureHash(fields,secret);
    if(received.length!==expected.length||!timingSafeEqual(Buffer.from(received),Buffer.from(expected)))throw new BadRequestException('Invalid JazzCash response signature');
    if(String(fields.pp_MerchantID)!==this.config.get<string>('JAZZCASH_MERCHANT_ID'))throw new BadRequestException('JazzCash merchant ID mismatch');
    if(String(fields.pp_TxnType)!=='MWALLET')throw new BadRequestException('Unexpected JazzCash transaction type');
    const payment=await this.prisma.payment.findFirst({where:{gatewayReference:String(fields.pp_TxnRefNo)},include:{booking:true}});if(!payment||payment.method!=='JAZZCASH'||fields.ppmpf_1!==payment.id||fields.ppmpf_2!==payment.bookingId)throw new NotFoundException('JazzCash payment reference not found');
    if(payment.status==='COMPLETED')return {success:true,paymentId:payment.id,alreadyProcessed:true};
    if(String(fields.pp_Amount)!==String(Math.round(Number(payment.amount)*100))||String(fields.pp_TxnCurrency)!=='PKR')throw new BadRequestException('JazzCash amount/currency mismatch');
    if(String(fields.pp_ResponseCode)!=='000'){await this.prisma.$transaction(async tx=>{await tx.payment.update({where:{id:payment.id},data:{status:'FAILED',gatewayResponse:fields}});await tx.paymentInstallment.updateMany({where:{paymentId:payment.id,status:'PENDING'},data:{paymentId:null}});});return {success:false,paymentId:payment.id};}
    const result=await this.prisma.$transaction(async tx=>{const fresh=await tx.payment.findUnique({where:{id:payment.id},include:{booking:true}});if(!fresh)throw new NotFoundException('Payment not found');if(fresh.status==='COMPLETED')return fresh;const updated=await this.applySuccessfulPayment(tx,fresh);await tx.payment.update({where:{id:payment.id},data:{gatewayResponse:fields,transactionReference:fields.pp_RetrievalReferenceNo??fields.pp_AuthCode??fields.pp_TxnRefNo}});return updated;},{isolationLevel:'Serializable' as any});
    await this.notifications.notify(payment.booking.userId,{key:'payment-confirmed',title:'Payment confirmed',message:`JazzCash payment for booking ${payment.booking.reference} has been confirmed.`,data:{bookingId:payment.bookingId,paymentId:payment.id},variables:{booking_reference:payment.booking.reference,payment_amount:String(payment.amount),currency:'PKR'},channels:['EMAIL','SMS','WHATSAPP']});
    return {success:true,paymentId:payment.id};
  }

  async initiateSafepayCheckout(userId:string,bookingId:string,amount:number,installmentId?:string){
    const secret=this.config.get<string>('SAFEPAY_SECRET_KEY');const publicKey=this.config.get<string>('SAFEPAY_PUBLIC_API_KEY');
    if(!secret||!publicKey)throw new BadRequestException('Safepay sandbox/live credentials are not configured');
    const booking=await this.prisma.booking.findFirst({where:{id:bookingId,userId,deletedAt:null}});
    if(!booking)throw new NotFoundException('Booking not found');
    if(!['PENDING','CONFIRMED'].includes(booking.status)||(booking.status==='PENDING'&&booking.expiresAt&&booking.expiresAt<=new Date()))throw new BadRequestException('Booking is not payable or its checkout hold expired');
    if(!Number.isFinite(amount)||amount<=0||amount>Number(booking.balanceAmount))throw new BadRequestException('Payment amount exceeds outstanding balance');
    const depositPercent=Number(process.env.MIN_BOOKING_DEPOSIT_PERCENT??30);if(Number(booking.paidAmount)===0&&!installmentId&&amount<Number(booking.total)*depositPercent/100)throw new BadRequestException(`Initial payment must be at least ${depositPercent}% of the booking total`);
    const supported=(this.config.get<string>('SAFEPAY_SUPPORTED_CURRENCIES','PKR,USD')).split(',').map(x=>x.trim().toUpperCase());if(!supported.includes(booking.currency))throw new BadRequestException(`Safepay is not enabled for ${booking.currency}`);
    const payment=await this.prisma.$transaction(async tx=>{
      if(installmentId){const installment=await tx.paymentInstallment.findFirst({where:{id:installmentId,bookingId,status:'PENDING',paymentId:null}});if(!installment||Math.abs(Number(installment.amount)-amount)>0.01)throw new BadRequestException('Instalment not found or amount does not match');}
      const created=await tx.payment.create({data:{bookingId,method:'CARD',status:'PROCESSING',amount,currency:booking.currency,gatewayName:'SAFEPAY'}});
      if(installmentId)await tx.paymentInstallment.update({where:{id:installmentId},data:{paymentId:created.id}});
      return created;
    },{isolationLevel:'Serializable' as any});
    try{
      const Safepay=require('@sfpy/node-core');const client=Safepay(secret,{authType:'secret',host:this.config.get<string>('SAFEPAY_HOST','https://sandbox.api.getsafepay.com')});
      const session=await client.payments.session.setup({merchant_api_key:publicKey,intent:this.config.get<string>('SAFEPAY_INTENT','CYBERSOURCE'),mode:'payment',entry_mode:'raw',currency:booking.currency,amount:Math.round(amount*100),metadata:{payment_id:payment.id,booking_id:booking.id,order_id:booking.reference},include_fees:false});
      const tracker=session?.data?.tracker?.token;if(!tracker)throw new BadRequestException('Safepay did not return a payment tracker');
      const passport=await client.auth.passport.create();const clientToken=passport?.data;if(typeof clientToken!=='string')throw new BadRequestException('Safepay did not return a checkout authentication token');
      const environment=this.config.get<string>('SAFEPAY_ENV','sandbox');
      const successUrl=new URL(this.config.get<string>('SAFEPAY_RETURN_URL','http://localhost:3000/payment/success'));
      successUrl.searchParams.set('paymentId',payment.id);
      const cancelUrl=new URL(this.config.get<string>('SAFEPAY_CANCEL_URL','http://localhost:3000/payment/cancel'));
      cancelUrl.searchParams.set('paymentId',payment.id);
      const checkout=client.checkouts.payment.create({tracker,tbt:clientToken,environment,source:'hosted',redirect_url:successUrl.toString(),cancel_url:cancelUrl.toString()});
      const checkoutUrl=typeof checkout==='string'?checkout:checkout?.url??checkout?.data?.url;
      if(typeof checkoutUrl!=='string'||!checkoutUrl.startsWith('https://'))throw new BadRequestException('Safepay did not return a valid checkout URL');
      await this.prisma.payment.update({where:{id:payment.id},data:{gatewayReference:tracker,gatewayResponse:{tracker:session.data.tracker,environment}}});
      return {paymentId:payment.id,tracker,checkoutUrl,environment,amount,currency:booking.currency};
    }catch(error){await this.prisma.$transaction(async tx=>{await tx.payment.update({where:{id:payment.id},data:{status:'FAILED',gatewayResponse:{error:error instanceof Error?error.message:'Safepay checkout setup failed'}}});if(installmentId)await tx.paymentInstallment.updateMany({where:{id:installmentId,paymentId:payment.id},data:{paymentId:null}});});throw error;}
  }

  async safepayWebhook(rawBody:Buffer,signature:string|undefined){
    const secret=this.config.get<string>('SAFEPAY_HMAC_SECRET');if(!secret)throw new BadRequestException('Safepay webhook HMAC secret is not configured');
    if(!rawBody||!signature)throw new BadRequestException('Safepay webhook signature or raw body is missing');
    if(!verifySafepaySignature(rawBody,signature,secret))throw new BadRequestException('Invalid Safepay webhook signature');
    let event:any;try{event=JSON.parse(rawBody.toString('utf8'));}catch{throw new BadRequestException('Invalid Safepay webhook JSON');}
    const tracker=event?.data?.tracker;if(!tracker)return {received:true,ignored:true};
    const payment=await this.prisma.payment.findFirst({where:{gatewayReference:tracker},include:{booking:true}});if(!payment)return {received:true,ignored:true};
    if(payment.status==='COMPLETED')return {received:true,alreadyProcessed:true};
    if(event.type==='payment.failed'){await this.prisma.$transaction(async tx=>{await tx.payment.update({where:{id:payment.id},data:{status:'FAILED',gatewayResponse:event}});await tx.paymentInstallment.updateMany({where:{paymentId:payment.id,status:'PENDING'},data:{paymentId:null}});});return {received:true,failed:true};}
    if(event.type!=='payment.succeeded'||event.data.state!=='TRACKER_ENDED')return {received:true,ignored:true};
    const receivedAmount=Number(event.data.amount)/100;if(Math.abs(receivedAmount-Number(payment.amount))>0.01||String(event.data.currency).toUpperCase()!==payment.currency)throw new BadRequestException('Safepay amount/currency does not match the recorded payment');
    const result=await this.prisma.$transaction(async tx=>{const fresh=await tx.payment.findUnique({where:{id:payment.id},include:{booking:true}});if(!fresh)throw new NotFoundException('Payment not found');if(fresh.status==='COMPLETED')return fresh;const updated=await this.applySuccessfulPayment(tx,fresh);await tx.payment.update({where:{id:payment.id},data:{gatewayResponse:event,transactionReference:event.data.token??event.token}});return updated;},{isolationLevel:'Serializable' as any});
    await this.notifications.notify(payment.booking.userId,{key:'payment-confirmed',title:'Payment confirmed',message:`Safepay payment for booking ${payment.booking.reference} has been confirmed.`,data:{bookingId:payment.bookingId,paymentId:payment.id},variables:{booking_reference:payment.booking.reference,payment_amount:String(payment.amount),currency:payment.currency},channels:['EMAIL','SMS','WHATSAPP']});
    return {received:true,processed:true,paymentId:payment.id};
  }

  async statusForUser(userId:string,paymentId:string){
    let payment=await this.prisma.payment.findFirst({where:{id:paymentId,booking:{userId}},include:{booking:true}});
    if(!payment)throw new NotFoundException('Payment not found');
    if(payment.gatewayName==='SAFEPAY'&&payment.status==='PROCESSING'&&payment.gatewayReference){
      const secret=this.config.get<string>('SAFEPAY_SECRET_KEY');
      if(secret){
        try{
          const Safepay=require('@sfpy/node-core');
          const client=Safepay(secret,{authType:'secret',host:this.config.get<string>('SAFEPAY_HOST','https://sandbox.api.getsafepay.com')});
          const response=await client.reporter.payments.fetch(payment.gatewayReference);
          const tracker=response?.data?.tracker;
          if(tracker?.state==='TRACKER_ENDED'){
            const quote=tracker.purchase_totals?.quote_amount;
            if(quote&&Number(quote.amount)/100===Number(payment.amount)&&String(quote.currency).toUpperCase()===payment.currency){
              let applied=false;
              await this.prisma.$transaction(async tx=>{
                const fresh=await tx.payment.findUnique({where:{id:payment!.id},include:{booking:true}});
                if(fresh&&fresh.status!=='COMPLETED'){
                  await this.applySuccessfulPayment(tx,fresh);
                  await tx.payment.update({where:{id:fresh.id},data:{gatewayResponse:response.data,transactionReference:tracker.token}});
                  applied=true;
                }
              },{isolationLevel:'Serializable' as any});
              if(applied)await this.notifications.notify(payment.booking.userId,{key:'payment-confirmed',title:'Payment confirmed',message:`Safepay payment for booking ${payment.booking.reference} has been confirmed.`,data:{bookingId:payment.bookingId,paymentId:payment.id},variables:{booking_reference:payment.booking.reference,payment_amount:String(payment.amount),currency:payment.currency},channels:['EMAIL','SMS','WHATSAPP']});
            }
          }
          payment=await this.prisma.payment.findUnique({where:{id:payment.id},include:{booking:true}})??payment;
        }catch{
          // Provider polling may be temporarily unavailable; return the last persisted state.
        }
      }
    }
    return {id:payment.id,status:payment.status,amount:payment.amount,currency:payment.currency,paidAt:payment.paidAt,method:payment.method,booking:{id:payment.booking.id,reference:payment.booking.reference,status:payment.booking.status,balanceAmount:payment.booking.balanceAmount}};
  }

  async createInstallmentPlan(userId: string, bookingId: string, count: number, intervalDays = 30) {
    if (![2,3].includes(count) || !Number.isInteger(intervalDays) || intervalDays < 7 || intervalDays > 180) throw new BadRequestException('Choose 2 or 3 instalments and an interval between 7 and 180 days');
    const booking = await this.prisma.booking.findFirst({ where: { id: bookingId, userId, deletedAt: null }, include: { installments: true } });
    if (!booking) throw new NotFoundException('Booking not found');
    if (!['PENDING','CONFIRMED'].includes(booking.status) || Number(booking.balanceAmount)<=0) throw new BadRequestException('This booking has no outstanding balance to schedule');
    if (booking.installments.length) throw new BadRequestException('An instalment plan already exists for this booking');
    const outstanding = Number(booking.balanceAmount); const base = Math.floor((outstanding / count) * 100) / 100;
    const rows = Array.from({length: count}, (_,i) => ({ bookingId, sequence: i+1, amount: i === count-1 ? Number((outstanding - base*(count-1)).toFixed(2)) : base, currency: booking.currency, dueDate: new Date(Date.now() + i*intervalDays*86400000), status: 'PENDING' as const }));
    await this.prisma.paymentInstallment.createMany({ data: rows });
    return this.prisma.paymentInstallment.findMany({ where: { bookingId, status: 'PENDING', paymentId: null }, orderBy: { sequence: 'asc' } });
  }

  async createManualTransfer(userId: string, bookingId: string, amount: number, receiptPath?: string, installmentId?: string, method: 'BANK_TRANSFER'|'PAY_AT_OFFICE' = 'BANK_TRANSFER') {
    if (!Number.isFinite(amount) || amount <= 0) throw new BadRequestException('Payment amount must be greater than zero');
    if(method==='BANK_TRANSFER'&&!receiptPath)throw new BadRequestException('Upload the bank transfer receipt before submitting payment');
    let uploadedReceipt:any=null;
    if(receiptPath){if(!receiptPath.startsWith('private/'))throw new BadRequestException('Receipt must reference a private uploaded file');uploadedReceipt=await this.prisma.customerDocument.findFirst({where:{userId,fileUrl:receiptPath,type:'OTHER',deletedAt:null}});if(!uploadedReceipt)throw new BadRequestException('Receipt upload was not found for this customer');}
    return this.prisma.$transaction(async tx=>{
      const booking=await tx.booking.findFirst({where:{id:bookingId,userId,deletedAt:null}});
      if(!booking)throw new NotFoundException('Booking not found');
      if(!['PENDING','CONFIRMED'].includes(booking.status))throw new BadRequestException('This booking is not payable');
      if(booking.status==='PENDING'&&booking.expiresAt&&booking.expiresAt<=new Date())throw new BadRequestException('The 30-minute checkout hold has expired. Please create a new booking.');
      if(amount>Number(booking.balanceAmount))throw new BadRequestException('Payment amount exceeds outstanding balance');
      const depositPercent=Number(process.env.MIN_BOOKING_DEPOSIT_PERCENT??30);
      if(!Number.isFinite(depositPercent)||depositPercent<0||depositPercent>100)throw new BadRequestException('MIN_BOOKING_DEPOSIT_PERCENT must be between 0 and 100');
      if(Number(booking.paidAmount)===0&&amount<Number(booking.total)*depositPercent/100)throw new BadRequestException(`Initial payment must be at least ${depositPercent}% of the booking total`);
      if(installmentId){const installment=await tx.paymentInstallment.findFirst({where:{id:installmentId,bookingId,status:'PENDING',paymentId:null}});if(!installment||Math.abs(Number(installment.amount)-amount)>0.01)throw new BadRequestException('Instalment not found or amount does not match');}
      const payment=await tx.payment.create({data:{bookingId,method,status:'PENDING',amount,currency:booking.currency,gatewayName:method==='BANK_TRANSFER'?'MANUAL_BANK_TRANSFER':'PAY_AT_OFFICE',receiptPath,...(receiptPath?{receipt:{create:{fileUrl:receiptPath,fileName:uploadedReceipt?.fileName}}}:{})}});
      if(installmentId)await tx.paymentInstallment.update({where:{id:installmentId},data:{paymentId:payment.id}});
      return payment;
    },{isolationLevel:'Serializable' as any});
  }

  private async applySuccessfulPayment(tx: any, payment: any, actorId?: string) {
    if (payment.status === 'COMPLETED') return payment;
    if (payment.booking.status === 'CANCELLED' || (payment.booking.status === 'PENDING' && payment.booking.expiresAt && payment.booking.expiresAt <= new Date())) throw new BadRequestException('Booking checkout hold has expired or booking was cancelled; reconcile this payment manually before confirming it');
    const updated = await tx.payment.update({ where: { id: payment.id }, data: { status: 'COMPLETED', paidAt: new Date() } });
    await tx.paymentInstallment.updateMany({ where: { paymentId: payment.id }, data: { status: 'COMPLETED', paidAt: new Date() } });
    const paidAmount = Number(payment.booking.paidAmount) + Number(payment.amount);
    const balanceAmount = Math.max(0, Number(payment.booking.total) - paidAmount);
    const nextStatus = balanceAmount === 0 ? 'PAID' : 'CONFIRMED';
    await tx.booking.update({ where: { id: payment.bookingId }, data: { paidAmount, balanceAmount, status: nextStatus, confirmedAt: payment.booking.confirmedAt ?? new Date() } });
    await tx.bookingStatusHistory.create({ data: { bookingId: payment.bookingId, oldStatus: payment.booking.status, newStatus: nextStatus, changedById: actorId, note: `Payment ${payment.id} confirmed` } });
    // Seat holds are converted only after payment is confirmed.
    const travellerCount = await tx.bookingTraveller.count({ where: { bookingId: payment.bookingId } });
    if (payment.booking.status === 'PENDING') {
      const hold=await tx.seatHold.findFirst({where:{departureId:payment.booking.departureId,userId:payment.booking.userId,sessionId:payment.bookingId,status:'ACTIVE',expiresAt:{gt:new Date()}}});if(!hold||hold.quantity<travellerCount)throw new BadRequestException('The booking seat hold is no longer active; payment requires manual reconciliation');
      const departure=await tx.departure.findUnique({where:{id:payment.booking.departureId}});if(!departure||departure.status!=='SCHEDULED'||departure.startDate<=new Date()||departure.seatsBooked+travellerCount>departure.seatsTotal)throw new BadRequestException('Departure capacity is no longer available; payment requires manual reconciliation');
      await tx.departure.update({ where: { id: payment.booking.departureId }, data: { seatsBooked: { increment: travellerCount } } });
      await tx.seatHold.updateMany({ where: { departureId: payment.booking.departureId, userId: payment.booking.userId, sessionId: payment.bookingId, status: 'ACTIVE' }, data: { status: 'CONVERTED' } });
    }
    const invoiceNumber = `SFT-INV-${payment.booking.reference}`;
    await tx.invoice.upsert({
      where: { bookingId: payment.bookingId },
      update: { status: balanceAmount === 0 ? 'PAID' : 'ISSUED' },
      create: {
        bookingId: payment.bookingId, invoiceNumber,
        status: balanceAmount === 0 ? 'PAID' : 'ISSUED',
        subtotal: payment.booking.subtotal, discount: payment.booking.discountAmount,
        tax: payment.booking.taxAmount, total: payment.booking.total,
        currency: payment.booking.currency,
        companyName: this.config.get<string>('COMPANY_NAME', 'Safarnama Tours (Pvt.) Ltd.'),
        companyNTN: this.config.get<string>('COMPANY_NTN'), issuedAt: new Date(),
        ...(Number(payment.booking.taxAmount) > 0 ? { taxLines: { create: { name: 'Sales tax', rate: Number(process.env.DEFAULT_TAX_RATE ?? 0), taxableAmount: payment.booking.subtotal, taxAmount: payment.booking.taxAmount } } } : {}),
      },
    });
    if (actorId) await tx.activityLog.create({data:{userId:actorId,action:'PAYMENT_CONFIRMED',module:'payments',entityType:'Payment',entityId:payment.id,description:`Payment confirmed for booking ${payment.booking.reference}`}});
    if (balanceAmount === 0) {
      await tx.bookingVoucher.upsert({
        where: { voucherNumber: `SFT-VCH-${payment.booking.reference}` },
        update: {},
        create: { bookingId: payment.bookingId, voucherNumber: `SFT-VCH-${payment.booking.reference}` },
      });
    }
    return updated;
  }



  async adminReviewReceipt(paymentId:string,actorId:string,approved:boolean,reason?:string,reconcileLate=false){
    const payment=await this.prisma.payment.findUnique({where:{id:paymentId},include:{booking:true,receipt:true}});
    if(!payment||payment.method!=='BANK_TRANSFER'||!payment.receipt)throw new NotFoundException('Bank transfer receipt not found');
    if(payment.status!=='PENDING')throw new BadRequestException('Only pending bank transfer receipts can be reviewed');
    if(!approved){
      const rejected=await this.prisma.$transaction(async tx=>{await tx.paymentReceipt.update({where:{paymentId},data:{rejectionReason:reason?.trim()||'Receipt rejected',approvedById:actorId}});const updated=await tx.payment.update({where:{id:paymentId},data:{status:'FAILED'}});await tx.activityLog.create({data:{userId:actorId,action:'BANK_TRANSFER_REJECTED',module:'payments_refunds',entityType:'Payment',entityId:paymentId,description:`Bank transfer receipt rejected for ${payment.booking.reference}`}});return updated;});
      await this.notifications.notify(payment.booking.userId,{key:'payment-receipt-rejected',title:'Payment receipt needs attention',message:`Your bank transfer receipt for booking ${payment.booking.reference} was not accepted. Please upload a new receipt.`,data:{bookingId:payment.bookingId,paymentId},variables:{booking_reference:payment.booking.reference,reason:reason??'Receipt rejected'},channels:['EMAIL','SMS','WHATSAPP']});return rejected;
    }
    const result=await this.prisma.$transaction(async tx=>{
      let fresh=await tx.payment.findUnique({where:{id:paymentId},include:{booking:true}});if(!fresh)throw new NotFoundException('Payment not found');
      if(reconcileLate&&fresh.booking.status==='PENDING'){
        const now=new Date();const departure=await tx.departure.findUnique({where:{id:fresh.booking.departureId}});if(!departure||departure.status!=='SCHEDULED'||departure.startDate<=now||(departure.bookingDeadline&&departure.bookingDeadline<=now))throw new BadRequestException('Departure is no longer bookable; reject the receipt and arrange a refund');
        const travellerCount=await tx.bookingTraveller.count({where:{bookingId:fresh.bookingId}});const holds=await tx.seatHold.aggregate({where:{departureId:departure.id,status:'ACTIVE',expiresAt:{gt:now},NOT:{sessionId:fresh.bookingId}},_sum:{quantity:true}});const held=holds._sum.quantity??0;
        const currentHold=await tx.seatHold.findFirst({where:{departureId:departure.id,userId:fresh.booking.userId,sessionId:fresh.bookingId,status:'ACTIVE',expiresAt:{gt:now}}});
        if(!currentHold){if(departure.seatsBooked+held+travellerCount>departure.seatsTotal)throw new BadRequestException('No seats remain for late-payment reconciliation; reject the receipt and arrange a refund');const expiresAt=new Date(now.getTime()+5*60*1000);await tx.seatHold.create({data:{departureId:departure.id,userId:fresh.booking.userId,sessionId:fresh.bookingId,quantity:travellerCount,status:'ACTIVE',expiresAt}});await tx.booking.update({where:{id:fresh.bookingId},data:{expiresAt}});fresh=await tx.payment.findUnique({where:{id:paymentId},include:{booking:true}});if(!fresh)throw new NotFoundException('Payment not found');}
      }
      await tx.paymentReceipt.update({where:{paymentId},data:{approvedAt:new Date(),approvedById:actorId,rejectionReason:null}});return this.applySuccessfulPayment(tx,fresh,actorId);
    },{isolationLevel:'Serializable' as any});
    await this.notifications.notify(payment.booking.userId,{key:'payment-confirmed',title:'Payment confirmed',message:`Your bank transfer for booking ${payment.booking.reference} has been verified.`,data:{bookingId:payment.bookingId,paymentId},variables:{booking_reference:payment.booking.reference,payment_amount:String(payment.amount),currency:payment.currency},channels:['EMAIL','SMS','WHATSAPP']});return result;
  }

  async adminConfirmOfficePayment(paymentId:string,userId:string){
    const payment=await this.prisma.payment.findUnique({where:{id:paymentId},include:{booking:true}});
    if(!payment||payment.method!=='PAY_AT_OFFICE')throw new NotFoundException('Pay-at-office payment not found');
    if(payment.status!=='PENDING')throw new BadRequestException('Only pending office payments can be confirmed');
    const result=await this.prisma.$transaction(async tx=>{const fresh=await tx.payment.findUnique({where:{id:paymentId},include:{booking:true}});if(!fresh)throw new NotFoundException('Payment not found');return this.applySuccessfulPayment(tx,fresh,userId);},{isolationLevel:'Serializable' as any});
    await this.notifications.notify(payment.booking.userId,{key:'payment-confirmed',title:'Payment confirmed',message:`Office payment for booking ${payment.booking.reference} has been confirmed.`,data:{bookingId:payment.bookingId,paymentId},variables:{booking_reference:payment.booking.reference,payment_amount:String(payment.amount),currency:payment.currency},channels:['EMAIL','SMS','WHATSAPP']});
    return result;
  }

  async adminList(user: any, query: any) {
    if (!user.roles?.includes('Super Admin') && !user.permissions?.includes('payments_refunds.view')) throw new ForbiddenException('Missing payments_refunds.view permission');
    const page = Math.max(1, Number(query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit ?? 20)));
    const where: any = query.status ? { status: query.status } : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        where,
        include: {
          receipt: true,
          refunds: true,
          booking: {
            include: {
              user: { select: { firstName: true, lastName: true, email: true } },
              package: { include: { translations: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.payment.count({ where }),
    ]);
    return { items, meta: { page, limit, total, pages: Math.ceil(total / limit) } };
  }
}
