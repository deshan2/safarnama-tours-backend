import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { basename, join } from 'node:path';
import { mkdirSync, unlinkSync, readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import sharp from 'sharp';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { PrismaService } from '../../database/prisma.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { RequirePermissions } from '../../common/decorators/roles.decorator';

const getUploadDir = () => { const dir=join(process.env.UPLOAD_DIR ?? 'uploads','public');mkdirSync(dir,{recursive:true});return dir; };
class CropImageDto { @IsInt() @Min(0) left!: number; @IsInt() @Min(0) top!: number; @IsInt() @Min(1) width!: number; @IsInt() @Min(1) height!: number; }
class UpdateMediaDto { @IsOptional() @IsString() altText?: string; @IsOptional() @IsString() folder?: string; }
function matchesAllowedSignature(filePath: string, mime: string): boolean {
  const bytes = readFileSync(filePath);
  const starts = (signature: number[]) => signature.every((b, i) => bytes[i] === b);
  if (mime === 'image/jpeg') return starts([0xff, 0xd8, 0xff]);
  if (mime === 'image/png') return starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (mime === 'image/webp') return bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (mime === 'image/gif') return bytes.toString('ascii', 0, 6) === 'GIF87a' || bytes.toString('ascii', 0, 6) === 'GIF89a';
  if (mime === 'application/pdf') return bytes.toString('ascii', 0, 5) === '%PDF-';
  if (mime === 'application/msword') return starts([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  if (mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return bytes.length >= 4 && starts([0x50, 0x4b, 0x03, 0x04]);
  return false;
}

@ApiTags('Media library') @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Controller('admin/media')
export class MediaController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('upload') @RequirePermissions('media_library.create') @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { storage: diskStorage({ destination: (_req,_file,cb)=>cb(null,getUploadDir()), filename: (_req, file, cb) => cb(null, `${Date.now()}-${randomBytes(8).toString('hex')}${({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'application/pdf': '.pdf', 'application/msword': '.doc', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx' } as Record<string,string>)[file.mimetype] ?? '.bin'}`) }), limits: { fileSize: 15 * 1024 * 1024 }, fileFilter: (_req,file,cb) => { const allowed = /^(image\/(jpeg|png|webp|gif)|application\/(pdf|msword|vnd.openxmlformats-officedocument.wordprocessingml.document))$/; cb(allowed.test(file.mimetype) ? null : new BadRequestException('Only image and document files are allowed'), allowed.test(file.mimetype)); } }))
  async upload(@CurrentUser() user: any, @UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('A file is required');
    if (!matchesAllowedSignature(file.path, file.mimetype)) { unlinkSync(file.path); throw new BadRequestException('Uploaded file content does not match the allowed file type'); }
    let filename=file.filename;let mimeType=file.mimetype;let fileSize=file.size;
    if(['image/jpeg','image/png','image/webp'].includes(file.mimetype)){
      const processed=`${Date.now()}-${randomBytes(8).toString('hex')}.webp`;
      const result=await sharp(file.path).rotate().resize({width:2400,height:2400,fit:'inside',withoutEnlargement:true}).webp({quality:82,effort:4}).toFile(join(getUploadDir(),processed));
      unlinkSync(file.path);filename=processed;mimeType='image/webp';fileSize=result.size;
    }
    const fileUrl = `/uploads/${filename}`;
    const asset=await this.prisma.mediaAsset.create({ data: { fileName: filename, originalName: file.originalname, fileUrl, mimeType, fileSize, uploadedById: user.sub } });
    await this.prisma.activityLog.create({data:{userId:user.sub,action:'MEDIA_UPLOADED',module:'media_library',entityType:'MediaAsset',entityId:asset.id,description:`Uploaded ${file.originalname}`}});
    return asset;
  }

  @Post(':id/crop') @RequirePermissions('media_library.update')
  async crop(@CurrentUser() user:any,@Param('id') id:string,@Body() dto:CropImageDto){
    const asset=await this.prisma.mediaAsset.findFirst({where:{id,deletedAt:null}});if(!asset||!asset.fileUrl.startsWith('/uploads/'))throw new NotFoundException('Media asset not found');if(!asset.mimeType.startsWith('image/'))throw new BadRequestException('Only image assets can be cropped');
    const source=join(getUploadDir(),basename(asset.fileUrl));const metadata=await sharp(source).metadata();
    if(!metadata.width||!metadata.height||dto.left+dto.width>metadata.width||dto.top+dto.height>metadata.height)throw new BadRequestException('Crop rectangle is outside the image bounds');
    const filename=`${Date.now()}-${randomBytes(8).toString('hex')}.webp`;const output=join(getUploadDir(),filename);
    const result=await sharp(source).extract({left:dto.left,top:dto.top,width:dto.width,height:dto.height}).webp({quality:82,effort:4}).toFile(output);
    const updated=await this.prisma.mediaAsset.update({where:{id},data:{fileName:filename,fileUrl:`/uploads/${filename}`,mimeType:'image/webp',fileSize:result.size}});
    if(source!==output)unlinkSync(source);
    await this.prisma.activityLog.create({data:{userId:user.sub,action:'MEDIA_CROPPED',module:'media_library',entityType:'MediaAsset',entityId:id,description:`Cropped media asset ${id}`}});return updated;
  }

  @Patch(':id') @RequirePermissions('media_library.update') async update(@CurrentUser() user:any,@Param('id') id:string,@Body() dto:UpdateMediaDto){const existing=await this.prisma.mediaAsset.findFirst({where:{id,deletedAt:null}});if(!existing)throw new NotFoundException('Media asset not found');const updated=await this.prisma.mediaAsset.update({where:{id},data:dto});await this.prisma.activityLog.create({data:{userId:user.sub,action:'MEDIA_UPDATED',module:'media_library',entityType:'MediaAsset',entityId:id,description:`Updated media asset ${id}`}});return updated;}
  @Delete(':id') @RequirePermissions('media_library.delete') async remove(@CurrentUser() user:any,@Param('id') id:string){const asset=await this.prisma.mediaAsset.findFirst({where:{id,deletedAt:null}});if(!asset)throw new NotFoundException('Media asset not found');await this.prisma.mediaAsset.update({where:{id},data:{deletedAt:new Date()}});await this.prisma.activityLog.create({data:{userId:user.sub,action:'MEDIA_DELETED',module:'media_library',entityType:'MediaAsset',entityId:id,description:`Soft-deleted media asset ${id}`}});return {deleted:true};}
  @Get() @RequirePermissions('media_library.view') list(@Query('folder') folder?: string) { return this.prisma.mediaAsset.findMany({ where: { deletedAt: null, ...(folder ? { folder } : {}) }, orderBy: { createdAt: 'desc' }, take: 100 }); }
}
