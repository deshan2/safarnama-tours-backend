import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsNumber, IsOptional, IsString, Min, MinLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { RefundsService } from './refunds.service';
class RefundRequestDto { @IsString() paymentId!: string; @IsNumber() @Min(0.01) amount!: number; @IsString() @MinLength(5) reason!: string; }
class RefundDecisionDto { @IsBoolean() approved!: boolean; @IsOptional() @IsString() reason?: string; }
class RefundCompleteDto { @IsString() @MinLength(3) externalReference!: string; }
@ApiTags('Refunds') @Controller()
export class RefundsController {
  constructor(private readonly refunds: RefundsService) {}
  @Post('account/refunds') @ApiBearerAuth() @UseGuards(JwtAuthGuard) request(@CurrentUser() u: any, @Body() dto: RefundRequestDto) { return this.refunds.request(u.sub,dto.paymentId,dto.amount,dto.reason); }
  @Get('admin/refunds') @ApiBearerAuth() @UseGuards(JwtAuthGuard,RolesGuard) @RequirePermissions('payments_refunds.view') list(@CurrentUser() u: any, @Query() q: any) { return this.refunds.list(u,q); }
  @Patch('admin/refunds/:id/decision') @ApiBearerAuth() @UseGuards(JwtAuthGuard,RolesGuard) @RequirePermissions('payments_refunds.update') decide(@CurrentUser() u: any,@Param('id') id: string,@Body() dto: RefundDecisionDto) { return this.refunds.decide(id,u.sub,dto.approved===true,dto.reason); }
  @Patch('admin/refunds/:id/complete') @ApiBearerAuth() @UseGuards(JwtAuthGuard,RolesGuard) @RequirePermissions('payments_refunds.update') complete(@CurrentUser() u: any,@Param('id') id: string,@Body() dto: RefundCompleteDto) { return this.refunds.complete(id,u.sub,dto.externalReference); }
}
