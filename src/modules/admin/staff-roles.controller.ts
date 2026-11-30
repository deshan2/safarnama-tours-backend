import { Body, Controller, Param, Post, UseGuards, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsString } from 'class-validator';
import { PrismaService } from '../../database/prisma.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { RequirePermissions } from '../../common/decorators/roles.decorator';
class AssignRoleDto { @IsString() roleId!: string; }
@ApiTags('Staff and roles') @ApiBearerAuth() @UseGuards(JwtAuthGuard,RolesGuard) @Controller('admin/staff')
export class StaffRolesController {
  constructor(private readonly prisma: PrismaService) {}
  @Post(':userId/roles') @RequirePermissions('staff_roles.update') async assign(@CurrentUser() actor:any,@Param('userId') userId:string,@Body() dto:AssignRoleDto){
    const [user,role]=await Promise.all([this.prisma.user.findFirst({where:{id:userId,deletedAt:null}}),this.prisma.role.findFirst({where:{id:dto.roleId,deletedAt:null}})]);
    if(!user||!role)throw new NotFoundException('User or role not found');
    const activeRoles=await this.prisma.userRole.findMany({where:{userId,status:'ACTIVE'},include:{role:true}});
    if(activeRoles.some((item:any)=>item.role.name==='Customer'))throw new ForbiddenException('Customer accounts cannot be assigned staff roles. Convert the account through an approved staff onboarding workflow first.');
    if(role.name==='Customer')throw new ForbiddenException('Customer role cannot be assigned through the staff role endpoint');
    if(role.name==='Super Admin'&&!actor.roles?.includes('Super Admin'))throw new ForbiddenException('Only a Super Admin can assign the Super Admin role');
    const result=await this.prisma.userRole.upsert({where:{userId_roleId:{userId,roleId:role.id}},update:{status:'ACTIVE'},create:{userId,roleId:role.id,status:'ACTIVE'}});
    await this.prisma.activityLog.create({data:{userId:actor.sub,action:'STAFF_ROLE_ASSIGNED',module:'staff_roles',entityType:'User',entityId:userId,description:`Assigned role ${role.name}`}});
    return result;
  }
}
