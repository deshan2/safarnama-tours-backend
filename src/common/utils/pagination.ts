import { BadRequestException } from '@nestjs/common';
export function parsePagination(page?: string | number, limit?: string | number) {
  const p = Number(page ?? 1), l = Number(limit ?? 20);
  if (!Number.isInteger(p) || p < 1 || !Number.isInteger(l) || l < 1 || l > 100) throw new BadRequestException('page must be >= 1 and limit must be between 1 and 100');
  return { page: p, limit: l, skip: (p - 1) * l };
}
