import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { PrismaService } from '../../database/prisma.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { RequirePermissions } from '../../common/decorators/roles.decorator';
import { NotificationDispatcher } from '../../integrations/notifications/notification-dispatcher.service';

class GuideApplicationReviewDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  adminNotes?: string;
}

@ApiTags('Guide applications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin/guide-applications')
export class AdminGuideApplicationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationDispatcher,
  ) {}

  @Get()
  @RequirePermissions('tour_guides.view')
  async findAll(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    const pageNumber = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 20));
    const validStatuses = ['PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED'];

    if (status && !validStatuses.includes(status)) {
      throw new BadRequestException('Invalid guide application status');
    }

    const where: any = {
      ...(status ? { status } : {}),
      ...(search?.trim()
        ? {
            OR: [
              { fullName: { contains: search.trim(), mode: 'insensitive' } },
              { email: { contains: search.trim(), mode: 'insensitive' } },
              { phone: { contains: search.trim() } },
              { city: { contains: search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.guideApplication.findMany({
        where,
        include: {
          user: {
            select: { firstName: true, lastName: true, email: true },
          },
        },
        orderBy: { appliedAt: 'desc' },
        skip: (pageNumber - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.guideApplication.count({ where }),
    ]);

    return {
      items,
      meta: {
        total,
        page: pageNumber,
        limit: pageSize,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  @Post(':id/approve')
  @RequirePermissions('tour_guides.update')
  async approve(
    @CurrentUser() actor: any,
    @Param('id') id: string,
    @Body() dto: GuideApplicationReviewDto,
  ) {
    const application = await this.prisma.guideApplication.findUnique({ where: { id } });
    if (!application) throw new NotFoundException('Guide application not found');
    if (application.status !== 'PENDING') throw new BadRequestException('Only pending applications can be approved');

    const result = await this.prisma.$transaction(async tx => {
      const existing = await tx.guideProfile.findFirst({ where: { userId: application.userId, deletedAt: null } });
      if (existing) throw new BadRequestException('This user already has a guide profile');

      const experienceText = application.experience ?? '';
      const years = Number(experienceText.match(/\d+/)?.[0] ?? 0);

      const profile = await tx.guideProfile.create({
        data: {
          userId: application.userId,
          bio: experienceText || `Approved tour guide based in ${application.city ?? 'Pakistan'}`,
          experienceYears: Math.min(years, 60),
          ...(application.certifications !== null ? { certifications: application.certifications as any } : {}),
          isAvailable: true,
        },
      });

      const languages = Array.isArray(application.languages)
        ? (application.languages as unknown[]).filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        : [];

      if (languages.length) {
        await tx.guideLanguage.createMany({
          data: languages.map(language => ({ guideProfileId: profile.id, language, proficiency: 'APPLICATION' })),
        });
      }

      const guideRole = await tx.role.findFirst({ where: { name: 'Guide', deletedAt: null } });
      if (guideRole) {
        await tx.userRole.upsert({
          where: { userId_roleId: { userId: application.userId, roleId: guideRole.id } },
          update: { status: 'ACTIVE' },
          create: { userId: application.userId, roleId: guideRole.id, status: 'ACTIVE' },
        });
      }

      await tx.guideApplication.update({ where: { id }, data: { status: 'APPROVED', adminNotes: dto.adminNotes } });
      await tx.activityLog.create({
        data: {
          userId: actor.sub,
          action: 'GUIDE_APPLICATION_APPROVED',
          module: 'tour_guides',
          entityType: 'GuideApplication',
          entityId: id,
          description: `Approved guide application for ${application.fullName}`,
        },
      });

      return profile;
    });

    await this.notifications.notify(application.userId, {
      key: 'guide-application-approved',
      title: 'Guide application approved',
      message: 'Your Safarnama tour guide application has been approved. You can now access your guide portal.',
      data: { guideProfileId: result.id },
      variables: { guide_name: application.fullName },
      channels: ['EMAIL', 'SMS', 'WHATSAPP'],
    });

    return result;
  }

  @Patch(':id/reject')
  @RequirePermissions('tour_guides.update')
  async reject(
    @CurrentUser() actor: any,
    @Param('id') id: string,
    @Body() dto: GuideApplicationReviewDto,
  ) {
    const application = await this.prisma.guideApplication.findUnique({ where: { id } });
    if (!application) throw new NotFoundException('Guide application not found');
    if (application.status !== 'PENDING') throw new BadRequestException('Only pending applications can be rejected');

    const result = await this.prisma.guideApplication.update({
      where: { id },
      data: { status: 'REJECTED', adminNotes: dto.adminNotes },
    });

    await this.prisma.activityLog.create({
      data: {
        userId: actor.sub,
        action: 'GUIDE_APPLICATION_REJECTED',
        module: 'tour_guides',
        entityType: 'GuideApplication',
        entityId: id,
        description: `Rejected guide application for ${application.fullName}`,
      },
    });

    return result;
  }
}
