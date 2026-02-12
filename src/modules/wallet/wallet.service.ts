import { prisma } from '../../shared/utils/database';
import { logger } from '../../shared/utils/logger';
import { createError } from '../../shared/utils/errorHandler';

export const walletService = {
  async getPartnerWallet(partnerId: string) {
    const partner = await prisma.partner.findUnique({
      where: { id: partnerId },
      select: {
        id: true,
        name: true,
        totalBalance: true,
        availableBalance: true,
        reserveBalance: true,
        reservePercentage: true,
        isActive: true,
      },
    });

    if (!partner) {
      throw createError('Partner not found', 404);
    }

    return partner;
  },

  async updateReservePercentage(partnerId: string, reservePercentage: number) {
    if (reservePercentage < 0 || reservePercentage > 100) {
      throw createError('Reserve percentage must be between 0 and 100', 400);
    }

    const partner = await prisma.partner.update({
      where: { id: partnerId },
      data: { reservePercentage },
      select: {
        id: true,
        name: true,
        reservePercentage: true,
      },
    });

    logger.info('Reserve percentage updated', {
      partnerId,
      reservePercentage,
    });

    return partner;
  },

  async getAllWallets() {
    const wallets = await prisma.partner.findMany({
      select: {
        id: true,
        name: true,
        totalBalance: true,
        availableBalance: true,
        reserveBalance: true,
        reservePercentage: true,
        isActive: true,
        user: {
          select: {
            email: true,
            role: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return wallets;
  },

  async addBalance(partnerId: string, amount: number, actorId: string) {
    if (amount <= 0) {
      throw createError('Amount must be positive', 400);
    }

    return await prisma.$transaction(async (tx: any) => {
      // Get current balances
      const partner = await tx.partner.findUnique({
        where: { id: partnerId },
      });

      if (!partner) {
        throw createError('Partner not found', 404);
      }

      // Update balances
      const updatedPartner = await tx.partner.update({
        where: { id: partnerId },
        data: {
          totalBalance: {
            increment: amount,
          },
          availableBalance: {
            increment: amount,
          },
        },
      });

      // Create ledger entry
      await tx.ledger.create({
        data: {
          partnerId,
          eventType: 'BALANCE_ADDED',
          amount,
          beforeTotal: partner.totalBalance,
          afterTotal: updatedPartner.totalBalance,
          beforeAvailable: partner.availableBalance,
          afterAvailable: updatedPartner.availableBalance,
          beforeReserve: partner.reserveBalance,
          afterReserve: updatedPartner.reserveBalance,
          actorId,
          notes: `Balance added: ${amount}`,
        },
      });

      logger.info('Balance added', { partnerId, amount, actorId });

      return {
        success: true,
        newBalance: updatedPartner.availableBalance,
      };
    });
  },
};
