import express from 'express';

import { authenticate, authorize } from '../../shared/middleware/auth';
import { walletController } from './wallet.controlle';

const router = express.Router();

// All wallet routes require authentication
router.use(authenticate);

// Get wallet for logged in partner
router.get('/my-wallet', walletController.getWallet);

// Update reserve percentage
router.put('/my-wallet/reserve', walletController.updateReservePercentage);

// Admin routes
router.get('/all', authorize('ADMIN'), walletController.getAllWallets);
router.get('/:partnerId', authorize('ADMIN'), walletController.getWallet);
router.put(
  '/:partnerId/reserve',
  authorize('ADMIN'),
  walletController.updateReservePercentage,
);
router.post(
  '/:partnerId/add-balance',
  authorize('ADMIN'),
  walletController.addBalance,
);

export { router as walletRouter };
