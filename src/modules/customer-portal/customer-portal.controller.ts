import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Query, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { join, basename } from 'node:path';
import { createReadStream, mkdirSync } from 'node:fs';
import { Response } from 'express';
import { randomBytes } from 'node:crypto';
import { TravellerDto } from './dto/traveller.dto';
import { CreateSupportTicketDto, SupportReplyDto, CreateVisaRequestDto } from './dto/support.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CustomerPortalService } from './customer-portal.service';
const getCustomerUploadDir=()=>{const dir=join(process.env.UPLOAD_DIR ?? 'uploads','private');mkdirSync(dir,{recursive:true});return dir;};
@ApiTags('Customer portal') @ApiBearerAuth() @UseGuards(JwtAuthGuard) @Controller('account')
export class CustomerPortalController {
  constructor(private readonly portal: CustomerPortalService) {}
  @Get() dashboard(@CurrentUser() u:any){return this.portal.dashboard(u.sub);}
  @Get('bookings') bookings(@CurrentUser() u:any,@Query('page') page='1',@Query('limit') limit='20'){return this.portal.bookingList(u.sub,Math.max(1,Number(page)),Math.min(100,Math.max(1,Number(limit))));}
  @Get('bookings/:id') booking(@CurrentUser() u:any,@Param('id') id:string){return this.portal.bookingDetail(u.sub,id);}
  @Get('travellers') travellers(@CurrentUser() u:any){return this.portal.travellers(u.sub);}
  @Post('travellers') createTraveller(@CurrentUser() u:any,@Body() dto:TravellerDto){return this.portal.createTraveller(u.sub,dto);}
  @Patch('travellers/:id') updateTraveller(@CurrentUser() u:any,@Param('id') id:string,@Body() dto:Partial<TravellerDto>){return this.portal.updateTraveller(u.sub,id,dto);}
  @Delete('travellers/:id') deleteTraveller(@CurrentUser() u:any,@Param('id') id:string){return this.portal.deleteTraveller(u.sub,id);}
  @Post('documents') @UseInterceptors(FileInterceptor('file',{storage:diskStorage({destination:(_req,_file,cb)=>cb(null,getCustomerUploadDir()),filename:(_req,file,cb)=>cb(null,`${Date.now()}-${randomBytes(8).toString('hex')}${({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'application/pdf': '.pdf', 'application/msword': '.doc', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx' } as Record<string,string>)[file.mimetype] ?? '.bin'}`)}),limits:{fileSize:10*1024*1024},fileFilter:(_req,file,cb)=>{const allowed=['image/jpeg','image/png','image/webp','application/pdf'];cb(allowed.includes(file.mimetype)?null:new BadRequestException('Only PDF and image documents are allowed'),allowed.includes(file.mimetype));}})) uploadDocument(@CurrentUser() u:any,@UploadedFile() file:Express.Multer.File,@Body('type') type:string,@Body('expiryDate') expiryDate?:string){if(!file)throw new BadRequestException('A document file is required');return this.portal.addDocument(u.sub,file,type,expiryDate);}
  @Get('documents/:id/download') async downloadDocument(@CurrentUser() u:any,@Param('id') id:string,@Res() res:Response){const item=await this.portal.privateDocument(u.sub,id);const filePath=join(process.cwd(),process.env.UPLOAD_DIR ?? 'uploads','private',basename(item.fileUrl));res.setHeader('Content-Type',item.mimeType ?? 'application/octet-stream');res.setHeader('Content-Disposition',`attachment; filename="${item.fileName.replace(/[\"\r\n]/g,'_')}"`);createReadStream(filePath).pipe(res);}
  @Post('payment-receipts') @UseInterceptors(FileInterceptor('file',{storage:diskStorage({destination:(_req,_file,cb)=>cb(null,getCustomerUploadDir()),filename:(_req,file,cb)=>cb(null,`${Date.now()}-${randomBytes(8).toString('hex')}${({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'application/pdf': '.pdf' } as Record<string,string>)[file.mimetype] ?? '.bin'}`)}),limits:{fileSize:10*1024*1024},fileFilter:(_req,file,cb)=>{const allowed=['image/jpeg','image/png','image/webp','application/pdf'];cb(allowed.includes(file.mimetype)?null:new BadRequestException('Only PDF and image receipts are allowed'),allowed.includes(file.mimetype));}})) uploadPaymentReceipt(@CurrentUser() u:any,@UploadedFile() file:Express.Multer.File){if(!file)throw new BadRequestException('Receipt file is required');return this.portal.addDocument(u.sub,file,'OTHER');}
  @Post('visa-requests/:id/documents') @UseInterceptors(FileInterceptor('file',{storage:diskStorage({destination:(_req,_file,cb)=>cb(null,getCustomerUploadDir()),filename:(_req,file,cb)=>cb(null,`${Date.now()}-${randomBytes(8).toString('hex')}${({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'application/pdf': '.pdf' } as Record<string,string>)[file.mimetype] ?? '.bin'}`)}),limits:{fileSize:10*1024*1024},fileFilter:(_req,file,cb)=>{const allowed=['image/jpeg','image/png','image/webp','application/pdf'];cb(allowed.includes(file.mimetype)?null:new BadRequestException('Only PDF and image documents are allowed'),allowed.includes(file.mimetype));}})) uploadVisaDocument(@CurrentUser() u:any,@Param('id') id:string,@UploadedFile() file:Express.Multer.File,@Body('documentType') documentType:string){if(!file)throw new BadRequestException('Visa document file is required');return this.portal.addVisaDocument(u.sub,id,file,documentType);}
  @Get('visa-requests/:id/documents/:documentId/download') async downloadVisaDocument(@CurrentUser() u:any,@Param('id') id:string,@Param('documentId') documentId:string,@Res() res:Response){const item=await this.portal.privateVisaDocument(u.sub,id,documentId);res.setHeader('Content-Type','application/octet-stream');res.setHeader('Content-Disposition',`attachment; filename="${item.fileName.replace(/[\"\r\n]/g,'_')}"`);createReadStream(join(process.cwd(),process.env.UPLOAD_DIR??'uploads','private',basename(item.fileUrl))).pipe(res);}
  @Delete('documents/:id') deleteDocument(@CurrentUser() u:any,@Param('id') id:string){return this.portal.deleteDocument(u.sub,id);}
  @Get('profile') profile(@CurrentUser() u: any) { return this.portal.profile(u.sub); }
  @Patch('profile') updateProfile(@CurrentUser() u: any, @Body() body: any) { return this.portal.updateProfile(u.sub, body); }
  @Get('compare') compare(@CurrentUser() u:any){return this.portal.compareList(u.sub);}
  @Post('compare/:packageId') addCompare(@CurrentUser() u:any,@Param('packageId') id:string){return this.portal.compareAdd(u.sub,id);}
  @Delete('compare/:id') removeCompare(@CurrentUser() u:any,@Param('id') id:string){return this.portal.compareRemove(u.sub,id);}
  @Get('wishlist') wishlist(@CurrentUser() u: any) { return this.portal.wishlist(u.sub); }
  @Post('wishlist/:packageId') addWishlist(@CurrentUser() u: any, @Param('packageId') id: string) { return this.portal.addWishlist(u.sub, id); }
  @Delete('wishlist/:id') removeWishlist(@CurrentUser() u: any, @Param('id') id: string) { return this.portal.removeWishlist(u.sub, id); }
  @Get('support') support(@CurrentUser() u: any) { return this.portal.supportTickets(u.sub); }
  @Post('support') createSupport(@CurrentUser() u: any, @Body() body: CreateSupportTicketDto) { return this.portal.createSupportTicket(u.sub, body); }
  @Get('support/:ticketId/messages/:messageId/attachments/:index/download') async downloadSupportAttachment(@CurrentUser() u:any,@Param('ticketId') ticketId:string,@Param('messageId') messageId:string,@Param('index') index:string,@Res() res:Response){const item=await this.portal.privateSupportAttachment(u.sub,ticketId,messageId,Number(index));res.setHeader('Content-Type',item.mimeType??'application/octet-stream');res.setHeader('Content-Disposition',`attachment; filename="${String(item.fileName??'support-file').replace(/[\"\r\n]/g,'_')}"`);createReadStream(join(process.cwd(),process.env.UPLOAD_DIR??'uploads','private',basename(item.fileUrl))).pipe(res);}
  @Post('support/:id/attachments') @UseInterceptors(FileInterceptor('file',{storage:diskStorage({destination:(_req,_file,cb)=>cb(null,getCustomerUploadDir()),filename:(_req,file,cb)=>cb(null,`${Date.now()}-${randomBytes(8).toString('hex')}${({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'application/pdf': '.pdf' } as Record<string,string>)[file.mimetype] ?? '.bin'}`)}),limits:{fileSize:10*1024*1024},fileFilter:(_req,file,cb)=>{const allowed=['image/jpeg','image/png','image/webp','application/pdf'];cb(allowed.includes(file.mimetype)?null:new BadRequestException('Only PDF and image attachments are allowed'),allowed.includes(file.mimetype));}})) supportAttachment(@CurrentUser() u:any,@Param('id') id:string,@UploadedFile() file:Express.Multer.File){if(!file)throw new BadRequestException('Attachment file is required');return this.portal.addSupportAttachment(u.sub,id,file);}
  @Post('support/:id/close') closeSupport(@CurrentUser() u:any,@Param('id') id:string){return this.portal.closeSupportTicket(u.sub,id);}
  @Post('support/:id/messages') replySupport(@CurrentUser() u: any, @Param('id') id: string, @Body() dto: SupportReplyDto) { return this.portal.replySupportTicket(u.sub, id, dto.message); }
  @Get('notifications') notifications(@CurrentUser() u: any) { return this.portal.notifications(u.sub); }
  @Patch('notifications/:id/read') readNotification(@CurrentUser() u: any, @Param('id') id: string) { return this.portal.markNotificationRead(u.sub, id); }
  @Get('visa-requests') visaRequests(@CurrentUser() u: any) { return this.portal.visaRequests(u.sub); }
  @Post('visa-requests') createVisa(@CurrentUser() u: any, @Body() body: CreateVisaRequestDto) { return this.portal.createVisaRequest(u.sub, body); }
}
