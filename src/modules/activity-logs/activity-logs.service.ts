import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class ActivityLogsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: any = {}) {
    const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 25));
    const where: any = {};
    if (query.module) where.module = String(query.module).slice(0, 80);
    if (query.action) where.action = String(query.action).slice(0, 80);
    if (query.userId) where.userId = String(query.userId);
    if (query.from || query.to) { const fromDate = query.from ? new Date(query.from) : undefined; const toDate = query.to ? new Date(query.to) : undefined; if ((fromDate && Number.isNaN(fromDate.getTime())) || (toDate && Number.isNaN(toDate.getTime())) || (fromDate && toDate && fromDate > toDate)) throw new BadRequestException('Invalid activity log date range'); where.createdAt = { ...(fromDate ? { gte: fromDate } : {}), ...(toDate ? { lte: toDate } : {}) }; }
    if (query.search) where.OR = ['description', 'entityType', 'entityId'].map((field) => ({ [field]: { contains: String(query.search).slice(0, 120), mode: 'insensitive' } }));
    const [items, total] = await this.prisma.$transaction([
      this.prisma.activityLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit, include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } } }),
      this.prisma.activityLog.count({ where }),
    ]);
    return { items, meta: { page, limit, total, pages: Math.ceil(total / limit) } };
  }
}
