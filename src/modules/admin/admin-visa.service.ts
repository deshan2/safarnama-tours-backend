import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../../database/prisma.service';
import { parsePagination } from '../../common/utils/pagination';
import { AdminCreateVisaRequestDto } from './dto/admin-create-visa-request.dto';
import { AdminUpdateVisaRequestDto } from './dto/admin-update-visa-request.dto';

const VISA_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'DOCUMENTS_REQUIRED',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
] as const;

const SAFE_DOCUMENT_SELECT = {
  id: true,
  visaRequestId: true,
  documentType: true,
  fileName: true,
  isVerified: true,
  uploadedAt: true,
  verifiedAt: true,
};

const SAFE_USER_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
};

@Injectable()
export class AdminVisaService {
  constructor(private readonly prisma: PrismaService) {}

  private async audit(
    actorId: string,
    action: string,
    entityId: string,
    description: string,
  ) {
    await this.prisma.activityLog.create({
      data: {
        userId: actorId,
        action,
        module: 'visa_tracking',
        entityType: 'VisaRequest',
        entityId,
        description,
      },
    });
  }

  async list(actor: any, query: any) {
    this.assertPermission(actor, 'view');

    const { page, limit, skip } = parsePagination(query.page, query.limit);
    const where: any = {};

    if (query.status) {
      if (!VISA_STATUSES.includes(query.status)) {
        throw new BadRequestException('Invalid visa status');
      }
      where.status = query.status;
    }

    if (query.search?.trim()) {
      const search = String(query.search).trim();
      where.OR = [
        { country: { contains: search, mode: 'insensitive' } },
        { reference: { contains: search, mode: 'insensitive' } },
        { visaType: { contains: search, mode: 'insensitive' } },
        {
          user: {
            OR: [
              { firstName: { contains: search, mode: 'insensitive' } },
              { lastName: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
            ],
          },
        },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.visaRequest.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: SAFE_USER_SELECT },
          documents: {
            select: SAFE_DOCUMENT_SELECT,
            orderBy: { uploadedAt: 'desc' },
          },
        },
      }),
      this.prisma.visaRequest.count({ where }),
    ]);

    return {
      items,
      meta: { page, limit, total, pages: Math.ceil(total / limit) },
    };
  }

  async findOne(actor: any, id: string) {
    this.assertPermission(actor, 'view');

    const item = await this.prisma.visaRequest.findUnique({
      where: { id },
      include: {
        user: { select: SAFE_USER_SELECT },
        documents: {
          select: SAFE_DOCUMENT_SELECT,
          orderBy: { uploadedAt: 'desc' },
        },
      },
    });

    if (!item) throw new NotFoundException('Visa request not found');
    return item;
  }

  async customers(actor: any, search?: string) {
    this.assertPermission(actor, 'view');

    const term = search?.trim();
    return this.prisma.user.findMany({
      where: {
        deletedAt: null,
        userRoles: {
          some: {
            status: 'ACTIVE',
            role: { name: 'Customer' },
          },
        },
        ...(term
          ? {
              OR: [
                { firstName: { contains: term, mode: 'insensitive' } },
                { lastName: { contains: term, mode: 'insensitive' } },
                { email: { contains: term, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      select: SAFE_USER_SELECT,
      orderBy: { firstName: 'asc' },
      take: 50,
    });
  }

  async create(actor: any, dto: AdminCreateVisaRequestDto) {
    this.assertPermission(actor, 'create');

    const customer = await this.prisma.user.findFirst({
      where: {
        id: dto.userId,
        deletedAt: null,
        userRoles: {
          some: {
            status: 'ACTIVE',
            role: { name: 'Customer' },
          },
        },
      },
      select: { id: true },
    });

    if (!customer) {
      throw new BadRequestException('A valid active customer account is required');
    }

    const reference =
      `VISA-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`;

    const created = await this.prisma.visaRequest.create({
      data: {
        userId: dto.userId,
        country: dto.country.trim(),
        visaType: dto.visaType?.trim() || null,
        notes: dto.notes?.trim() || null,
        reference,
        status: 'DRAFT',
      },
      include: {
        user: { select: SAFE_USER_SELECT },
        documents: { select: SAFE_DOCUMENT_SELECT },
      },
    });

    await this.audit(
      actor.sub,
      'VISA_REQUEST_CREATED',
      created.id,
      `Created visa request ${reference}`,
    );

    return created;
  }

  async update(actor: any, id: string, dto: AdminUpdateVisaRequestDto) {
    this.assertPermission(actor, 'update');

    const existing = await this.prisma.visaRequest.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('Visa request not found');

    if (!Object.keys(dto).length) {
      throw new BadRequestException('No update fields provided');
    }

    const now = new Date();
    const nextStatus = dto.status ?? existing.status;
    const data: any = {
      ...(dto.country !== undefined ? { country: dto.country.trim() } : {}),
      ...(dto.visaType !== undefined ? { visaType: dto.visaType.trim() || null } : {}),
      ...(dto.notes !== undefined ? { notes: dto.notes.trim() || null } : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
    };

    if (
      ['SUBMITTED', 'UNDER_REVIEW'].includes(nextStatus) &&
      !existing.submittedAt
    ) {
      data.submittedAt = now;
    }

    if (['APPROVED', 'REJECTED'].includes(nextStatus)) {
      if (!existing.decidedAt || existing.status !== nextStatus) {
        data.decidedAt = now;
      }
    } else if (dto.status !== undefined) {
      data.decidedAt = null;
    }

    const updated = await this.prisma.visaRequest.update({
      where: { id },
      data,
      include: {
        user: { select: SAFE_USER_SELECT },
        documents: { select: SAFE_DOCUMENT_SELECT },
      },
    });

    await this.audit(
      actor.sub,
      'VISA_REQUEST_UPDATED',
      id,
      `Updated visa request ${existing.reference ?? id}`,
    );

    return updated;
  }

  async verifyDocument(actor: any, id: string, verified: boolean) {
    this.assertPermission(actor, 'update');

    const document = await this.prisma.visaDocument.findUnique({
      where: { id },
      select: { id: true, visaRequestId: true, fileName: true },
    });

    if (!document) throw new NotFoundException('Visa document not found');

    const updated = await this.prisma.visaDocument.update({
      where: { id },
      data: {
        isVerified: verified,
        verifiedAt: verified ? new Date() : null,
      },
      select: SAFE_DOCUMENT_SELECT,
    });

    await this.prisma.activityLog.create({
      data: {
        userId: actor.sub,
        action: verified ? 'VISA_DOCUMENT_VERIFIED' : 'VISA_DOCUMENT_UNVERIFIED',
        module: 'visa_tracking',
        entityType: 'VisaDocument',
        entityId: id,
        description: `${verified ? 'Verified' : 'Unverified'} visa document ${document.fileName}`,
      },
    });

    return updated;
  }


  async addDocument(
    actor: any,
    requestId: string,
    documentType: string,
    originalName: string,
    file: Express.Multer.File,
  ) {
    this.assertPermission(actor, 'update');

    const request = await this.prisma.visaRequest.findUnique({
      where: { id: requestId },
      select: { id: true, reference: true },
    });

    if (!request) throw new NotFoundException('Visa request not found');

    const document = await this.prisma.visaDocument.create({
      data: {
        visaRequestId: requestId,
        documentType,
        fileName: originalName,
        fileUrl: `private/${file.filename}`,
      },
      select: SAFE_DOCUMENT_SELECT,
    });

    try {
      await this.prisma.activityLog.create({
        data: {
          userId: actor.sub,
          action: 'VISA_DOCUMENT_UPLOADED',
          module: 'visa_tracking',
          entityType: 'VisaDocument',
          entityId: document.id,
          description: `Uploaded ${documentType} for visa request ${request.reference ?? requestId}`,
        },
      });
    } catch (auditError) {
      console.error('Visa document upload audit failed:', auditError);
    }

    return document;
  }
  private assertPermission(actor: any, action: string) {
    if (actor.roles?.includes('Super Admin')) return;

    const permission = `visa_tracking.${action}`;
    if (!actor.permissions?.includes(permission)) {
      throw new ForbiddenException(`Missing permission: ${permission}`);
    }
  }
}