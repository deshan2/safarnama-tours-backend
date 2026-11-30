import { Controller, Get, Param, UseGuards, NotFoundException } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../database/prisma.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { RequirePermissions } from '../../common/decorators/roles.decorator';
@ApiTags('Admin customers') @ApiBearerAuth() @UseGuards(JwtAuthGuard,RolesGuard) @Controller('admin/customers')
export class AdminCustomersController {
  constructor(private readonly prisma:PrismaService){}
  @Get(':id/bookings') @RequirePermissions('customers.view') async bookingHistory(@Param('id') id:string){
    const customer=await this.prisma.user.findFirst({where:{id,deletedAt:null,userRoles:{some:{status:'ACTIVE',role:{name:'Customer'}}}},select:{id:true,firstName:true,lastName:true,email:true,phone:true,preferredLocale:true,preferredCurrency:true}});
    if(!customer)throw new NotFoundException('Customer not found');
    const bookings=await this.prisma.booking.findMany({where:{userId:id,deletedAt:null},orderBy:{createdAt:'desc'},include:{package:{include:{translations:true,destination:{include:{translations:true}}}},departure:true,payments:{select:{status:true,amount:true,currency:true,method:true,paidAt:true}}}});
    return {customer,bookings};
  }
}
