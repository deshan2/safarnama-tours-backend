import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}
  async overview() {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const tomorrow = new Date(todayStart); tomorrow.setDate(tomorrow.getDate() + 1);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const previousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const yearStart = new Date(now.getFullYear(), 0, 1);
    const [customers, destinations, packages, bookings, todayBookings, pendingBookings, confirmedBookings, pendingPayments, pendingPaymentTotals, paid, pendingEnquiries, openTickets, recentBookings, recentEnquiries, upcomingDepartures, topPackageCounts, bookingHistory, monthlyPayments] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null, status: 'ACTIVE', profile: { isNot: null } } }),
      this.prisma.destination.count({ where: { deletedAt: null, status: 'PUBLISHED' } }),
      this.prisma.tourPackage.count({ where: { deletedAt: null, status: 'PUBLISHED' } }),
      this.prisma.booking.count({ where: { deletedAt: null } }),
      this.prisma.booking.count({ where: { deletedAt: null, createdAt: { gte: todayStart, lt: tomorrow } } }),
      this.prisma.booking.count({ where: { status: 'PENDING', deletedAt: null } }),
      this.prisma.booking.count({ where: { status: 'CONFIRMED', deletedAt: null } }),
      this.prisma.payment.count({ where: { status: 'PENDING' } }),
      this.prisma.payment.groupBy({ by: ['currency'], where: { status: 'PENDING' }, _sum: { amount: true } }),
      this.prisma.payment.groupBy({ by: ['currency'], where: { status: 'COMPLETED', paidAt: { gte: monthStart } }, _sum: { amount: true } }),
      this.prisma.enquiry.count({ where: { status: 'NEW', deletedAt: null } }),
      this.prisma.supportTicket.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING_FOR_CUSTOMER'] } } }),
      this.prisma.booking.findMany({ take: 8, orderBy: { createdAt: 'desc' }, include: { user: { select: { firstName: true, lastName: true, email: true } }, package: { include: { translations: true } } } }),
      this.prisma.enquiry.findMany({ take: 8, orderBy: { createdAt: 'desc' } }),
      this.prisma.departure.findMany({ where: { status: 'SCHEDULED', startDate: { gte: now }, deletedAt: null }, include: { package: { include: { translations: true, destination: { include: { translations: true } } } } }, orderBy: { startDate: 'asc' }, take: 6 }),
      this.prisma.booking.groupBy({ by: ['packageId'], where: { deletedAt: null, createdAt: { gte: yearStart } }, _count: { _all: true }, orderBy: { _count: { packageId: 'desc' } }, take: 5 }),
      this.prisma.booking.findMany({ where: { createdAt: { gte: previousMonth }, deletedAt: null }, select: { createdAt: true } }),
      this.prisma.payment.findMany({ where: { status: 'COMPLETED', paidAt: { gte: previousMonth } }, select: { amount: true, currency: true, paidAt: true } }),
    ]);
    const topPackages = await Promise.all(topPackageCounts.map(async item => ({ count: item._count._all, package: await this.prisma.tourPackage.findUnique({ where: { id: item.packageId }, include: { translations: true, destination: { include: { translations: true } } } }) })));
    const bookingTrendMap = new Map<string, number>();
    for (const booking of bookingHistory) { const key = `${booking.createdAt.getFullYear()}-${String(booking.createdAt.getMonth() + 1).padStart(2, '0')}`; bookingTrendMap.set(key, (bookingTrendMap.get(key) ?? 0) + 1); }
    return {
      cards: { customers, destinations, packages, bookings, todayBookings, pendingBookings, confirmedBookings, pendingPayments, pendingPaymentTotals, revenueThisMonthByCurrency: paid, newEnquiries: pendingEnquiries, openSupportTickets: openTickets },
      recentBookings, recentEnquiries, upcomingDepartures, topPackages,
      bookingTrend: [...bookingTrendMap.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, count]) => ({ month, count })),
      paymentTrend: monthlyPayments,
    };
  }
}
