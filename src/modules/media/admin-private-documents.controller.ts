import { Controller, Get, Param, Res, UseGuards, NotFoundException } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { InternalServerErrorException } from '@nestjs/common';
import { basename, join, resolve, relative, isAbsolute } from 'node:path';
import { PrismaService } from '../../database/prisma.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { RequirePermissions } from '../../common/decorators/roles.decorator';
@ApiTags('Private customer documents') @ApiBearerAuth() @UseGuards(JwtAuthGuard,RolesGuard) @Controller('admin')
export class AdminPrivateDocumentsController {
  constructor(private readonly prisma:PrismaService){}
  @Get('customers/:userId/documents/:id/download') @RequirePermissions('customers.view') async customerDocument(@Param('userId') userId:string,@Param('id') id:string,@Res() res:Response){const item=await this.prisma.customerDocument.findFirst({where:{id,userId,deletedAt:null}});if(!item||!item.fileUrl.startsWith('private/'))throw new NotFoundException('Private document not found');res.setHeader('Content-Type',item.mimeType??'application/octet-stream');res.setHeader('Content-Disposition',`attachment; filename="${item.fileName.replace(/[\"\r\n]/g,'_')}"`);createReadStream(join(process.cwd(),process.env.UPLOAD_DIR??'uploads','private',basename(item.fileUrl))).pipe(res);}
  @Get('visa/documents/:id/download')
  @RequirePermissions('visa_tracking.view')
  async visaDocument(@Param('id') id: string, @Res() res: Response) {
    const item = await this.prisma.visaDocument.findUnique({
      where: { id },
      select: {
        id: true,
        visaRequestId: true,
        fileName: true,
        fileUrl: true,
      },
    });

    if (!item || typeof item.fileUrl !== 'string') {
      throw new NotFoundException('Visa document not found');
    }

    const storedPath = item.fileUrl;

    if (!storedPath.startsWith('private/') || storedPath.includes('\\')) {
      throw new NotFoundException('Visa document not found');
    }

    const storedName = storedPath.slice('private/'.length);

    if (!storedName || storedName !== basename(storedName) || storedName.includes('..')) {
      throw new NotFoundException('Visa document not found');
    }

    const privateRoot = resolve(
      process.cwd(),
      process.env.UPLOAD_DIR ?? 'uploads',
      'private',
    );

    const filePath = resolve(privateRoot, storedName);
    const pathFromRoot = relative(privateRoot, filePath);

    if (
      !pathFromRoot ||
      pathFromRoot.startsWith('..') ||
      isAbsolute(pathFromRoot) ||
      !existsSync(filePath)
    ) {
      throw new NotFoundException('Visa document file not found');
    }

    let fileStats;
    try {
      fileStats = statSync(filePath);
    } catch {
      throw new NotFoundException('Visa document file not found');
    }

    if (!fileStats.isFile()) {
      throw new NotFoundException('Visa document file not found');
    }

    const safeName = basename(item.fileName)
      .replace(/[^a-zA-Z0-9._ -]/g, '_')
      .replace(/^\.+$/, '') || 'visa-document';

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('Content-Length', fileStats.size);
    res.setHeader('Cache-Control', 'private, no-store');

    try {
      await pipeline(createReadStream(filePath), res);
    } catch {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      throw new InternalServerErrorException('Unable to download visa document');
    }
  }
  @Get('support/:ticketId/messages/:messageId/attachments/:index/download') @RequirePermissions('customers.view') async supportAttachment(@Param('ticketId') ticketId:string,@Param('messageId') messageId:string,@Param('index') index:string,@Res() res:Response){const message=await this.prisma.supportMessage.findFirst({where:{id:messageId,ticketId}});if(!message||!Array.isArray(message.attachments))throw new NotFoundException('Support attachment not found');const item=(message.attachments as any[])[Number(index)];if(!item||typeof item.fileUrl!=='string'||!item.fileUrl.startsWith('private/'))throw new NotFoundException('Support attachment not found');res.setHeader('Content-Type',item.mimeType??'application/octet-stream');res.setHeader('Content-Disposition',`attachment; filename="${String(item.fileName??'support-file').replace(/[\"\r\n]/g,'_')}"`);createReadStream(join(process.cwd(),process.env.UPLOAD_DIR??'uploads','private',basename(item.fileUrl))).pipe(res);}
  @Get('payments/:paymentId/receipt') @RequirePermissions('payments_refunds.view') async paymentReceipt(@Param('paymentId') paymentId:string,@Res() res:Response){const item=await this.prisma.paymentReceipt.findUnique({where:{paymentId}});if(!item||!item.fileUrl.startsWith('private/'))throw new NotFoundException('Payment receipt not found');res.setHeader('Content-Type','application/octet-stream');res.setHeader('Content-Disposition',`attachment; filename="${(item.fileName??'payment-receipt').replace(/[\"\r\n]/g,'_')}"`);createReadStream(join(process.cwd(),process.env.UPLOAD_DIR??'uploads','private',basename(item.fileUrl))).pipe(res);}
}
