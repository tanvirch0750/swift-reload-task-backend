import { prisma } from '../../shared/utils/database';
import { logger } from '../../shared/utils/logger';
import { createError } from '../../shared/utils/errorHandler';
import { LedgerFilter } from './ledger.model';

export const ledgerService = {
  async getLedgers(
    filter: LedgerFilter,
    userId?: string,
    userRole?: string,
    userPartnerId?: string,
  ) {
    const {
      partnerId,
      eventType,
      startDate,
      endDate,
      page = 1,
      limit = 20,
    } = filter;

    const where: any = {};

    // Apply filters
    if (partnerId) {
      where.partnerId = partnerId;
    } else if (userRole !== 'ADMIN' && userPartnerId) {
      // Non-admin users can only see their own ledgers
      where.partnerId = userPartnerId;
    }

    if (eventType) {
      where.eventType = eventType;
    }

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }

    const skip = (page - 1) * limit;

    const [ledgers, total] = await Promise.all([
      prisma.ledger.findMany({
        where,
        include: {
          partner: {
            select: {
              id: true,
              name: true,
            },
          },
          order: {
            select: {
              id: true,
              amount: true,
              status: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.ledger.count({ where }),
    ]);

    return {
      ledgers,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    };
  },
};
