import { prisma } from '../../shared/utils/database';
import { logger } from '../../shared/utils/logger';
import { createError } from '../../shared/utils/errorHandler';
import {
  CreateOrderInput,
  OrderFilter,
  SimulateProviderResponse,
} from './order.model';

export const orderService = {
  async simulateProviderCall(
    amount: number,
  ): Promise<SimulateProviderResponse> {
    // Simulate provider response - 90% success rate
    const success = Math.random() > 0.1;
    // const success = false;

    await new Promise((resolve) => setTimeout(resolve, 100)); // Simulate network delay

    if (success) {
      return {
        success: true,
        providerRef: `PROV-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        message: 'Payment processed successfully',
      };
    } else {
      return {
        success: false,
        message: 'Provider payment failed',
      };
    }
  },

  async createReserveTransaction(
    partnerId: string,
    amount: number,
    orderId: string,
    actorId: string,
  ) {
    return await prisma.$transaction(async (tx: any) => {
      // Get partner with current balances
      const partner = await tx.partner.findUnique({
        where: { id: partnerId },
      });

      if (!partner) {
        throw createError('Partner not found', 404);
      }

      // Check if enough available balance
      if (partner.availableBalance < amount) {
        throw createError('Insufficient available balance', 400);
      }

      // Calculate reserve amount
      const reserveAmount = (amount * partner.reservePercentage) / 100;

      // Update balances
      const updatedPartner = await tx.partner.update({
        where: { id: partnerId },
        data: {
          availableBalance: {
            decrement: amount,
          },
          reserveBalance: {
            increment: reserveAmount,
          },
        },
      });

      // Create ledger entry for reserve
      await tx.ledger.create({
        data: {
          partnerId,
          orderId,
          eventType: 'RESERVE_CREATED',
          amount: reserveAmount,
          beforeTotal: partner.totalBalance,
          afterTotal: updatedPartner.totalBalance,
          beforeAvailable: partner.availableBalance,
          afterAvailable: updatedPartner.availableBalance,
          beforeReserve: partner.reserveBalance,
          afterReserve: updatedPartner.reserveBalance,
          actorId,
          notes: `Reserve created for order ${orderId}, amount: ${amount}, reserve: ${reserveAmount}`,
        },
      });

      logger.info('Reserve created', {
        partnerId,
        orderId,
        amount,
        reserveAmount,
      });

      return {
        reserveAmount,
        partner: updatedPartner,
      };
    });
  },

  async releaseReserve(
    partnerId: string,
    orderId: string,
    actorId: string,
    reason: string,
  ) {
    return await prisma.$transaction(async (tx: any) => {
      // Get order to find reserve amount
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { partner: true },
      });

      if (!order) {
        throw createError('Order not found', 404);
      }

      // Calculate reserve amount
      const reserveAmount =
        (order.amount * order.partner.reservePercentage) / 100;

      // Update balances
      const updatedPartner = await tx.partner.update({
        where: { id: partnerId },
        data: {
          availableBalance: {
            increment: order.amount,
          },
          reserveBalance: {
            decrement: reserveAmount,
          },
        },
      });

      // Create ledger entry
      await tx.ledger.create({
        data: {
          partnerId,
          orderId,
          eventType: 'RESERVE_RELEASED',
          amount: reserveAmount,
          beforeTotal: order.partner.totalBalance,
          afterTotal: updatedPartner.totalBalance,
          beforeAvailable: order.partner.availableBalance,
          afterAvailable: updatedPartner.availableBalance,
          beforeReserve: order.partner.reserveBalance,
          afterReserve: updatedPartner.reserveBalance,
          actorId,
          notes: `Reserve released: ${reason}`,
        },
      });

      logger.info('Reserve released', { partnerId, orderId, reason });

      return { success: true };
    });
  },

  async captureReserve(partnerId: string, orderId: string, actorId: string) {
    return await prisma.$transaction(async (tx: any) => {
      // Get order
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { partner: true },
      });

      if (!order) {
        throw createError('Order not found', 404);
      }

      // Calculate reserve amount
      const reserveAmount =
        (order.amount * order.partner.reservePercentage) / 100;

      // Update balances (only remove reserve, total balance remains same)
      const updatedPartner = await tx.partner.update({
        where: { id: partnerId },
        data: {
          reserveBalance: {
            decrement: reserveAmount,
          },
        },
      });

      // Create ledger entry
      await tx.ledger.create({
        data: {
          partnerId,
          orderId,
          eventType: 'RESERVE_CAPTURED',
          amount: reserveAmount,
          beforeTotal: order.partner.totalBalance,
          afterTotal: updatedPartner.totalBalance,
          beforeAvailable: order.partner.availableBalance,
          afterAvailable: updatedPartner.availableBalance,
          beforeReserve: order.partner.reserveBalance,
          afterReserve: updatedPartner.reserveBalance,
          actorId,
          notes: `Reserve captured for confirmed order`,
        },
      });

      logger.info('Reserve captured', { partnerId, orderId });

      return { success: true };
    });
  },

  async createOrder(
    input: CreateOrderInput,
    userId: string,
    idempotencyKey?: string,
    partnerId?: string,
  ) {
    return await prisma.$transaction(async (tx: any) => {
      // If no partner ID provided, try to get from user
      if (!partnerId) {
        const user = await tx.user.findUnique({
          where: { id: userId },
          select: { partnerId: true },
        });

        if (!user?.partnerId) {
          throw createError('Partner ID required', 400);
        }

        partnerId = user.partnerId;
      }

      // Check if order with idempotency key already exists
      if (idempotencyKey) {
        const existingOrder = await tx.order.findUnique({
          where: { idempotencyKey },
        });

        if (existingOrder) {
          logger.info('Idempotent order found', {
            idempotencyKey,
            orderId: existingOrder.id,
          });
          return existingOrder;
        }
      }

      // Create order
      const order = await tx.order.create({
        data: {
          partnerId,
          amount: input.amount,
          status: 'PENDING',
          idempotencyKey,
          metadata: input.metadata,
        },
      });

      // Create initial ledger entry
      await tx.ledger.create({
        data: {
          partnerId,
          orderId: order.id,
          eventType: 'ORDER_CREATED',
          amount: input.amount,
          beforeTotal: 0,
          afterTotal: 0,
          beforeAvailable: 0,
          afterAvailable: 0,
          beforeReserve: 0,
          afterReserve: 0,
          actorId: userId,
          notes: `Order created with amount ${input.amount}`,
        },
      });

      logger.info('Order created', {
        orderId: order.id,
        partnerId,
        amount: input.amount,
      });

      return order;
    });
  },

  async processOrder(orderId: string, userId: string) {
    return await prisma.$transaction(
      async (tx: any) => {
        // Get order with partner
        const order = await tx.order.findUnique({
          where: { id: orderId },
          include: { partner: true },
        });

        if (!order) {
          throw createError('Order not found', 404);
        }

        if (order.status !== 'PENDING') {
          throw createError(`Order already ${order.status.toLowerCase()}`, 400);
        }

        // Create reserve
        const { reserveAmount } = await this.createReserveTransaction(
          order.partnerId,
          Number(order.amount),
          orderId,
          userId,
        );

        // Simulate provider call
        const providerResponse = await this.simulateProviderCall(
          Number(order.amount),
        );

        let updatedOrder;

        if (providerResponse.success) {
          // Provider success - confirm order
          updatedOrder = await tx.order.update({
            where: { id: orderId },
            data: {
              status: 'CONFIRMED',
              providerRef: providerResponse.providerRef,
            },
          });

          // Capture reserve
          await this.captureReserve(order.partnerId, orderId, userId);

          logger.info('Order confirmed', { orderId });
        } else {
          // Provider failed - rollback
          updatedOrder = await tx.order.update({
            where: { id: orderId },
            data: {
              status: 'FAILED',
            },
          });

          // Release reserve
          await this.releaseReserve(
            order.partnerId,
            orderId,
            userId,
            'Provider payment failed',
          );

          logger.warn('Order failed', { orderId });
        }

        return {
          order: updatedOrder,
          providerResponse,
        };
      },
      {
        maxWait: 5000,
        timeout: 10000,
      },
    );
  },

  async refundOrder(orderId: string, userId: string) {
    return await prisma.$transaction(async (tx: any) => {
      // Get order with partner
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { partner: true },
      });

      if (!order) {
        throw createError('Order not found', 404);
      }

      if (order.status !== 'CONFIRMED') {
        throw createError('Only confirmed orders can be refunded', 400);
      }

      // Update order status
      const updatedOrder = await tx.order.update({
        where: { id: orderId },
        data: {
          status: 'REFUNDED',
        },
      });

      // Refund the amount to available balance
      const updatedPartner = await tx.partner.update({
        where: { id: order.partnerId },
        data: {
          availableBalance: {
            increment: order.amount,
          },
        },
      });

      // Create ledger entry for refund
      await tx.ledger.create({
        data: {
          partnerId: order.partnerId,
          orderId,
          eventType: 'REFUND_PROCESSED',
          amount: Number(order.amount),
          beforeTotal: order.partner.totalBalance,
          afterTotal: updatedPartner.totalBalance,
          beforeAvailable: order.partner.availableBalance,
          afterAvailable: updatedPartner.availableBalance,
          beforeReserve: order.partner.reserveBalance,
          afterReserve: updatedPartner.reserveBalance,
          actorId: userId,
          notes: `Order refunded: ${order.amount}`,
        },
      });

      logger.info('Order refunded', { orderId });

      return updatedOrder;
    });
  },

  async getOrderById(
    orderId: string,
    userId?: string,
    userRole?: string,
    userPartnerId?: string,
  ) {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        partner: {
          select: {
            id: true,
            name: true,
            totalBalance: true,
            availableBalance: true,
            reserveBalance: true,
          },
        },
        ledgers: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            eventType: true,
            amount: true,
            beforeAvailable: true,
            afterAvailable: true,
            beforeReserve: true,
            afterReserve: true,
            actorId: true,
            notes: true,
            createdAt: true,
          },
        },
      },
    });

    if (!order) {
      throw createError('Order not found', 404);
    }

    // Check access
    if (userRole !== 'ADMIN' && userPartnerId !== order.partnerId) {
      throw createError('Access denied', 403);
    }

    return order;
  },

  async getOrders(
    filter: OrderFilter,
    userId?: string,
    userRole?: string,
    userPartnerId?: string,
  ) {
    const {
      partnerId,
      status,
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
      // Non-admin users can only see their own orders
      where.partnerId = userPartnerId;
    }

    if (status) {
      where.status = status;
    }

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }

    const skip = (page - 1) * limit;

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          partner: {
            select: {
              id: true,
              name: true,
            },
          },
          ledgers: {
            take: 1,
            orderBy: { createdAt: 'desc' },
            select: {
              eventType: true,
              createdAt: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.order.count({ where }),
    ]);

    return {
      orders,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    };
  },

  async getOrderLedgers(orderId: string) {
    const ledgers = await prisma.ledger.findMany({
      where: { orderId },
      orderBy: { createdAt: 'desc' },
      include: {
        partner: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return ledgers;
  },
};
