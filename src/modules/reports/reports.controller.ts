import { Controller, Get, Header, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { RequirePermissions } from '../../common/decorators/roles.decorator';
import { ReportsService } from './reports.service';
@ApiTags('Reports') @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Controller('admin/reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}
  @Get('sales') @RequirePermissions('reports.view') sales(@Query('from') from?: string,@Query('to') to?: string,@Query('packageId') packageId?:string,@Query('destinationId') destinationId?:string,@Query('staffId') staffId?:string) { return this.reports.sales(from,to,{packageId,destinationId,staffId}); }
  @Get('bookings') @RequirePermissions('reports.view') bookings(@Query('from') from?: string,@Query('to') to?: string) { return this.reports.bookings(from,to); }
  @Get('sales.csv') @Header('Content-Type','text/csv; charset=utf-8') @Header('Content-Disposition','attachment; filename="safarnama-sales.csv"') @RequirePermissions('reports.export') salesCsv(@Query('from') from?: string,@Query('to') to?: string,@Query('packageId') packageId?:string,@Query('destinationId') destinationId?:string,@Query('staffId') staffId?:string) { return this.reports.salesCsv(from,to,{packageId,destinationId,staffId}); }
  @Get('sales.xlsx') @RequirePermissions('reports.export') async salesExcel(@Query('from') from:string|undefined,@Query('to') to:string|undefined,@Query('packageId') packageId?:string,@Query('destinationId') destinationId?:string,@Query('staffId') staffId?:string,@Res() response?:Response){const file=await this.reports.salesExcel(from,to,{packageId,destinationId,staffId});response!.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');response!.setHeader('Content-Disposition','attachment; filename="safarnama-sales.xlsx"');response!.send(file);}
}
