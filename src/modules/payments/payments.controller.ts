import { Body, Controller, Get, Headers, Param, Post, Query, Req, Res, UseGuards, RawBodyRequest } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { RequirePermissions } from '../../common/decorators/roles.decorator';
import { PaymentsService } from './payments.service';
import { Request, Response } from 'express';
class ManualPaymentDto { @IsString() bookingId!: string; @IsNumber() @Min(0.01) amount!: number; @IsOptional() @IsString() receiptPath?: string; @IsOptional() @IsIn(['BANK_TRANSFER','PAY_AT_OFFICE']) method?: 'BANK_TRANSFER'|'PAY_AT_OFFICE'; @IsOptional() @IsString() installmentId?: string; }
class ReceiptReviewDto { @IsBoolean() approved!: boolean; @IsOptional() @IsString() reason?: string; @IsOptional() @IsBoolean() reconcileLate?: boolean; }
class JazzCashCheckoutDto { @IsString() bookingId!: string; @IsNumber() @Min(0.01) amount!: number; @IsOptional() @IsString() installmentId?: string; }
class SafepayCheckoutDto { @IsString() bookingId!: string; @IsNumber() @Min(0.01) amount!: number; @IsOptional() @IsString() installmentId?: string; }
class InstallmentPlanDto { @IsString() bookingId!: string; @IsInt() @IsIn([2,3]) count!: number; @IsOptional() @IsInt() intervalDays?: number; }
@ApiTags('Payments') @Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}
  @Post('payments/jazzcash/checkout') @ApiBearerAuth() @UseGuards(JwtAuthGuard) jazzcashCheckout(@CurrentUser() user:any,@Body() dto:JazzCashCheckoutDto){return this.payments.initiateJazzCashCheckout(user.sub,dto.bookingId,dto.amount,dto.installmentId);}
  @Post('payments/webhooks/jazzcash') async jazzcashReturn(@Body() body:any,@Res() response:Response){const result=await this.payments.jazzCashReturn(body);const base=(process.env.FRONTEND_URL??'http://localhost:3000').replace(/\/$/,'');return response.redirect(303,`${base}/payment/${result.success?'success':'cancel'}?paymentId=${encodeURIComponent(result.paymentId)}`);}
  @Post('payments/safepay/checkout') @ApiBearerAuth() @UseGuards(JwtAuthGuard) safepayCheckout(@CurrentUser() user:any,@Body() dto:SafepayCheckoutDto){return this.payments.initiateSafepayCheckout(user.sub,dto.bookingId,dto.amount,dto.installmentId);}
  @Get('payments/:id/status') @ApiBearerAuth() @UseGuards(JwtAuthGuard) status(@CurrentUser() user:any,@Param('id') id:string){return this.payments.statusForUser(user.sub,id);}
  @Post('payments/webhooks/safepay') safepayWebhook(@Req() request:RawBodyRequest<Request>,@Headers('x-sfpy-signature') signature?:string){return this.payments.safepayWebhook(request.rawBody!,signature);}
  @Get('admin/payments') @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @RequirePermissions('payments_refunds.view') adminList(@CurrentUser() user: any, @Query() query: any) { return this.payments.adminList(user, query); }
  @Post('payments/installment-plan') @ApiBearerAuth() @UseGuards(JwtAuthGuard) plan(@CurrentUser() user:any,@Body() dto:InstallmentPlanDto){return this.payments.createInstallmentPlan(user.sub,dto.bookingId,dto.count,dto.intervalDays ?? 30);}
  @Post('payments/manual-transfer') @ApiBearerAuth() @UseGuards(JwtAuthGuard) manual(@CurrentUser() user: any, @Body() dto: ManualPaymentDto) { return this.payments.createManualTransfer(user.sub, dto.bookingId, dto.amount, dto.receiptPath, dto.installmentId, dto.method ?? 'BANK_TRANSFER'); }
  @Post('admin/payments/:id/review-receipt') @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @RequirePermissions('payments_refunds.update') reviewReceipt(@CurrentUser() user:any,@Param('id') id:string,@Body() dto:ReceiptReviewDto){return this.payments.adminReviewReceipt(id,user.sub,dto.approved,dto.reason,dto.reconcileLate===true);}
  @Post('admin/payments/:id/confirm-office') @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @RequirePermissions('payments_refunds.update') confirmOffice(@CurrentUser() user:any,@Param('id') id:string){return this.payments.adminConfirmOfficePayment(id,user.sub);}
}
