import { Response, NextFunction } from 'express';
import { orderService } from './order.service';
import { AuthRequest } from '../../shared/middleware/auth';
import { createError } from '../../shared/utils/errorHandler';

export const orderController = {
  async createOrder(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        throw createError('Authentication required', 401);
      }

      console.log('=========================req.user', req.user);

      const idempotencyKey = req.header('Idempotency-Key');
      const order = await orderService.createOrder(
        req.body,
        req.user.id,
        idempotencyKey,
        req.user.partnerId,
      );

      res.status(201).json({ success: true, data: order });
    } catch (error) {
      next(error);
    }
  },

  async processOrder(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        throw createError('Authentication required', 401);
      }

      const result = await orderService.processOrder(
        req.params.id as string,
        req.user.id,
      );

      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  },

  async refundOrder(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        throw createError('Authentication required', 401);
      }

      const order = await orderService.refundOrder(
        req.params.id as string,
        req.user.id,
      );

      res.status(200).json({ success: true, data: order });
    } catch (error) {
      next(error);
    }
  },

  async getOrder(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const order = await orderService.getOrderById(
        req.params.id as string,
        req.user?.id,
        req.user?.role,
        req.user?.partnerId,
      );

      res.status(200).json({ success: true, data: order });
    } catch (error) {
      next(error);
    }
  },

  async getOrders(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const {
        partnerId,
        status,
        startDate,
        endDate,
        page = 1,
        limit = 20,
      } = req.query;

      const filter = {
        partnerId: partnerId as string,
        status: status as any,
        startDate: startDate ? new Date(startDate as string) : undefined,
        endDate: endDate ? new Date(endDate as string) : undefined,
        page: parseInt(page as string) || 1,
        limit: parseInt(limit as string) || 20,
      };

      const result = await orderService.getOrders(
        filter,
        req.user?.id,
        req.user?.role,
        req.user?.partnerId,
      );

      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  },

  async getOrderLedgers(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const ledgers = await orderService.getOrderLedgers(
        req.params.id as string,
      );

      res.status(200).json({ success: true, data: ledgers });
    } catch (error) {
      next(error);
    }
  },
};
