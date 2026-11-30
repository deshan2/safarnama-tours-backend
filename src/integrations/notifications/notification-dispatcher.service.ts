import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { EmailService } from '../email/email.service';
import { SmsService } from '../sms/sms.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';

type NotificationInput = { key: string; title: string; message: string; data?: Record<string, unknown>; variables?: Record<string,string|number>; channels?: Array<'EMAIL'|'SMS'|'WHATSAPP'> };
@Injectable()
export class NotificationDispatcher {
  private readonly logger=new Logger(NotificationDispatcher.name);
  constructor(private readonly prisma:PrismaService,private readonly email:EmailService,private readonly sms:SmsService,private readonly whatsapp:WhatsappService){}
  private interpolate(value:string,vars:Record<string,string|number>){return value.replace(/{{\s*([a-zA-Z0-9_]+)\s*}}/g,(_m,key)=>String(vars[key]??''));}
  async notify(userId:string,input:NotificationInput){
    const user=await this.prisma.user.findUnique({where:{id:userId},select:{email:true,phone:true,preferredLocale:true}});
    if(!user)return {notified:false};
    await this.prisma.notification.create({data:{userId,type:input.key.includes('payment')?'PAYMENT':input.key.includes('booking')||input.key.includes('departure')?'BOOKING':'GENERAL',title:input.title,message:input.message,data:input.data as any}});
    const locale=user.preferredLocale||'en';
    for(const channel of input.channels??['EMAIL','SMS','WHATSAPP']){
      const template=await this.prisma.notificationTemplate.findFirst({where:{key:input.key,channel,locale,isActive:true,deletedAt:null}}) ?? await this.prisma.notificationTemplate.findFirst({where:{key:input.key,channel,locale:'en',isActive:true,deletedAt:null}});
      if(!template)continue;
      const body=this.interpolate(template.body,input.variables??{});
      try{
        if(channel==='EMAIL'&&user.email)await this.email.send(user.email,this.interpolate(template.subject??input.title,input.variables??{}),body,input.key);
        if(channel==='SMS'&&user.phone)await this.sms.send(user.phone,body);
        if(channel==='WHATSAPP'&&user.phone)await this.whatsapp.send(user.phone,body);
      }catch(error){this.logger.error(`Notification delivery failed (${channel}/${input.key})`,error instanceof Error?error.stack:undefined);}
    }
    return {notified:true};
  }
}
