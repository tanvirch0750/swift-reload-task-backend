import { Response, NextFunction } from 'express';
import { walletService } from './wallet.service';
import { AuthRequest } from '../../shared/middleware/auth';
import { createError } from '../../shared/utils/errorHandler';

export const walletController = {
  async getWallet(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      console.log('=========================req.params', req.params);

      const partnerId = req.params.partnerId || req.user?.partnerId;

      if (!partnerId) {
        throw createError('Partner ID required', 400);
      }

      // Check if user has access to this wallet
      if (req.user?.role !== 'ADMIN' && req.user?.partnerId !== partnerId) {
        throw createError('Access denied', 403);
      }

      const wallet = await walletService.getPartnerWallet(partnerId as string);
      res.status(200).json({ success: true, data: wallet });
    } catch (error) {
      next(error);
    }
  },

  async updateReservePercentage(
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) {
    try {
      const partnerId = req.params.partnerId || req.user?.partnerId;
      const { reservePercentage } = req.body;

      if (!partnerId) {
        throw createError('Partner ID required', 400);
      }

      // Only admin or the partner can update
      if (req.user?.role !== 'ADMIN' && req.user?.partnerId !== partnerId) {
        throw createError('Access denied', 403);
      }

      const result = await walletService.updateReservePercentage(
        partnerId as string,
        reservePercentage,
      );

      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  },

  async getAllWallets(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const wallets = await walletService.getAllWallets();
      res.status(200).json({ success: true, data: wallets });
    } catch (error) {
      next(error);
    }
  },

  async addBalance(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const partnerId = req.params.partnerId;
      const { amount } = req.body;

      if (!partnerId || !amount) {
        throw createError('Partner ID and amount required', 400);
      }

      if (!req.user) {
        throw createError('Authentication required', 401);
      }

      const result = await walletService.addBalance(
        partnerId as string,
        amount,
        req.user.id,
      );

      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  },
};
