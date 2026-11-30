import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AdminResourceService } from './admin-resource.service';
@ApiTags('Admin resources') @ApiBearerAuth() @UseGuards(JwtAuthGuard) @Controller('admin/resources')
export class AdminResourcesController {
  constructor(private readonly resources: AdminResourceService) {}
  @Get(':resource/export.csv') async exportCsv(@CurrentUser() u:any,@Param('resource') resource:string,@Query() query:any,@Res() response:Response){const csv=await this.resources.exportCsv(resource,u,query);response.setHeader('Content-Type','text/csv; charset=utf-8');response.setHeader('Content-Disposition',`attachment; filename="safarnama-${resource}.csv"`);response.send(csv);}
  @Get(':resource/export.xlsx') async exportExcel(@CurrentUser() u:any,@Param('resource') resource:string,@Query() query:any,@Res() response:Response){const file=await this.resources.exportExcel(resource,u,query);response.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');response.setHeader('Content-Disposition',`attachment; filename="safarnama-${resource}.xlsx"`);response.send(file);}
  @Get(':resource') list(@CurrentUser() user: any, @Param('resource') resource: string, @Query() query: any) { return this.resources.list(user, resource, query); }
  @Get(':resource/:id') findOne(@CurrentUser() user: any, @Param('resource') resource: string, @Param('id') id: string) { return this.resources.findOne(user, resource, id); }
  @Post(':resource') create(@CurrentUser() user: any, @Param('resource') resource: string, @Body() body: Record<string, unknown>) { return this.resources.create(user, resource, body); }
  @Patch(':resource/:id') update(@CurrentUser() user: any, @Param('resource') resource: string, @Param('id') id: string, @Body() body: Record<string, unknown>) { return this.resources.update(user, resource, id, body); }
  @Delete(':resource/:id') remove(@CurrentUser() user: any, @Param('resource') resource: string, @Param('id') id: string) { return this.resources.remove(user, resource, id); }
}
