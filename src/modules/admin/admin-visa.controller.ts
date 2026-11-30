import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AdminCreateVisaRequestDto } from './dto/admin-create-visa-request.dto';
import { AdminUpdateVisaRequestDto } from './dto/admin-update-visa-request.dto';
import { AdminVisaService } from './admin-visa.service';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { mkdirSync, readFileSync, unlinkSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { basename, join } from 'node:path';
import { ApiConsumes } from '@nestjs/swagger';
import { UploadedFile, UseInterceptors } from '@nestjs/common';


const VISA_PRIVATE_DIR = () => {
  const directory = join(process.cwd(), process.env.UPLOAD_DIR ?? 'uploads', 'private');
  mkdirSync(directory, { recursive: true });
  return directory;
};

const VISA_MIME_EXTENSIONS: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function isValidVisaFileSignature(filePath: string, mime: string): boolean {
  const bytes = readFileSync(filePath);
  const starts = (signature: number[]) =>
    signature.every((value, index) => bytes[index] === value);

  if (mime === 'application/pdf') {
    return bytes.length >= 5 && bytes.toString('ascii', 0, 5) === '%PDF-';
  }
  if (mime === 'image/jpeg') return starts([0xff, 0xd8, 0xff]);
  if (mime === 'image/png') {
    return starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  }
  if (mime === 'image/webp') {
    return bytes.length >= 12 &&
      bytes.toString('ascii', 0, 4) === 'RIFF' &&
      bytes.toString('ascii', 8, 12) === 'WEBP';
  }
  return false;
}
@ApiTags('Admin Visa Tracking')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin/visa')
export class AdminVisaController {
  constructor(private readonly service: AdminVisaService) {}

  @Get('requests')
  @RequirePermissions('visa_tracking.view')
  list(@CurrentUser() actor: any, @Query() query: any) {
    return this.service.list(actor, query);
  }

  @Get('customers')
  @RequirePermissions('visa_tracking.view')
  customers(@CurrentUser() actor: any, @Query('search') search?: string) {
    return this.service.customers(actor, search);
  }

  @Get('requests/:id')
  @RequirePermissions('visa_tracking.view')
  findOne(@CurrentUser() actor: any, @Param('id') id: string) {
    return this.service.findOne(actor, id);
  }

  @Post('requests')
  @RequirePermissions('visa_tracking.create')
  create(
    @CurrentUser() actor: any,
    @Body() dto: AdminCreateVisaRequestDto,
  ) {
    return this.service.create(actor, dto);
  }

  @Patch('requests/:id')
  @RequirePermissions('visa_tracking.update')
  update(
    @CurrentUser() actor: any,
    @Param('id') id: string,
    @Body() dto: AdminUpdateVisaRequestDto,
  ) {
    return this.service.update(actor, id, dto);
  }

  @Patch('documents/:id/verify')
  @RequirePermissions('visa_tracking.update')
  verifyDocument(
    @CurrentUser() actor: any,
    @Param('id') id: string,
    @Body('isVerified') isVerified: boolean,
  ) {
    if (typeof isVerified !== 'boolean') {
      throw new BadRequestException('isVerified must be a boolean');
    }
    return this.service.verifyDocument(actor, id, isVerified);
  }
  @Post('requests/:id/documents')
  @RequirePermissions('visa_tracking.update')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req, _file, callback) => callback(null, VISA_PRIVATE_DIR()),
        filename: (_req, file, callback) => {
          const extension = VISA_MIME_EXTENSIONS[file.mimetype];
          callback(
            null,
            `${Date.now()}-${randomBytes(16).toString('hex')}${extension ?? '.bin'}`,
          );
        },
      }),
      limits: { fileSize: 10 * 1024 * 1024, files: 1 },
      fileFilter: (_req, file, callback) => {
        const allowed = Object.prototype.hasOwnProperty.call(
          VISA_MIME_EXTENSIONS,
          file.mimetype,
        );
        callback(
          allowed ? null : new BadRequestException('Only PDF, JPEG, PNG and WebP files are allowed'),
          allowed,
        );
      },
    }),
  )
  async uploadDocument(
    @CurrentUser() actor: any,
    @Param('id') id: string,
    @Body('documentType') documentType: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('A file is required');

    try {
      if (
        typeof documentType !== 'string' ||
        documentType.trim().length < 2 ||
        documentType.trim().length > 60
      ) {
        throw new BadRequestException('Document type must be between 2 and 60 characters');
      }

      if (!isValidVisaFileSignature(file.path, file.mimetype)) {
        throw new BadRequestException('Uploaded file content does not match its declared file type');
      }

      const originalName = basename(file.originalname).replace(/[\r\n"]/g, '_').slice(0, 255);

      return await this.service.addDocument(
        actor,
        id,
        documentType.trim(),
        originalName || 'visa-document',
        file,
      );
    } catch (error) {
      try {
        unlinkSync(file.path);
      } catch {
        // The temporary upload may already have been removed.
      }
      throw error;
    }
  }
}