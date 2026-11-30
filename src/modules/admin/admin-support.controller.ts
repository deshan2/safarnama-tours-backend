import { Body, Controller, ForbiddenException, NotFoundException, Param, Patch, Post, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';
import { PrismaService } from '../../database/prisma.service';
import { NotificationDispatcher } from '../../integrations/notifications/notification-dispatcher.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { RequirePermissions } from '../../common/decorators/roles.decorator';
class StaffReplyDto { @IsString() @MinLength(2) message!: string; }
class SupportStatusDto { @IsString() status!: string; }
@ApiTags('Admin support') @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Controller('admin/support')
export class AdminSupportController {
  constructor(private readonly prisma:PrismaService,private readonly notifications:NotificationDispatcher){}
  @Post(':id/messages') @RequirePermissions('customers.update') async reply(@CurrentUser() u:any,@Param('id') id:string,@Body() dto:StaffReplyDto){const ticket=await this.prisma.supportTicket.findUnique({where:{id}});if(!ticket)throw new NotFoundException('Support ticket not found');if(ticket.status==='CLOSED')throw new ForbiddenException('Closed ticket cannot receive replies');const reply=await this.prisma.$transaction(async tx=>{const item=await tx.supportMessage.create({data:{ticketId:id,senderId:u.sub,message:dto.message,isStaff:true}});await tx.supportTicket.update({where:{id},data:{status:'WAITING_FOR_CUSTOMER'}});await tx.activityLog.create({data:{userId:u.sub,action:'SUPPORT_REPLY_SENT',module:'customers',entityType:'SupportTicket',entityId:id,description:`Staff replied to support ticket ${ticket.reference}`}});return item;});await this.notifications.notify(ticket.userId,{key:'support-reply',title:'Support team replied',message:`Our team replied to support ticket ${ticket.reference}.`,data:{ticketId:id},variables:{ticket_reference:ticket.reference},channels:['EMAIL','SMS','WHATSAPP']});return reply;}
  @Patch(':id/status') @RequirePermissions('customers.update') async status(@CurrentUser() u:any,@Param('id') id:string,@Body() dto:SupportStatusDto){if(!['OPEN','IN_PROGRESS','WAITING_FOR_CUSTOMER','RESOLVED','CLOSED'].includes(dto.status))throw new BadRequestException('Invalid support status');const ticket=await this.prisma.supportTicket.findUnique({where:{id}});if(!ticket)throw new NotFoundException('Support ticket not found');return this.prisma.$transaction(async tx=>{const updated=await tx.supportTicket.update({where:{id},data:{status:dto.status as any,...(dto.status==='CLOSED'?{closedAt:new Date()}:{})}});await tx.activityLog.create({data:{userId:u.sub,action:'SUPPORT_STATUS_UPDATED',module:'customers',entityType:'SupportTicket',entityId:id,description:`Support ticket ${ticket.reference} status changed from ${ticket.status} to ${dto.status}`}});return updated;});}
}
