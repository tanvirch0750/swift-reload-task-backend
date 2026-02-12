import { Request, Response, NextFunction } from 'express';
import { ledgerService } from './ledger.service';
import { AuthRequest } from '../../shared/middleware/auth';
import { createError } from '../../shared/utils/errorHandler';

export const ledgerController = {
  async getLedgers(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const {
        partnerId,
        eventType,
        startDate,
        endDate,
        page = 1,
        limit = 20,
      } = req.query;

      const filter = {
        partnerId: partnerId as string,
        eventType: eventType as string,
        startDate: startDate ? new Date(startDate as string) : undefined,
        endDate: endDate ? new Date(endDate as string) : undefined,
        page: parseInt(page as string) || 1,
        limit: parseInt(limit as string) || 20,
      };

      const result = await ledgerService.getLedgers(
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
};
