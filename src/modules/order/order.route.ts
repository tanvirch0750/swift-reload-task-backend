import express from 'express';
import { orderController } from './order.controller';
import {
  authenticate,
  authorize,
  requirePartner,
} from '../../shared/middleware/auth';
import { idempotency } from '../../shared/middleware/idempotency';
import { validate } from '../../shared/utils/validation';
import { orderSchema } from '../../shared/utils/validation';

const router = express.Router();

// All order routes require authentication
router.use(authenticate);

// Create order (with idempotency middleware)
router.post(
  '/',
  requirePartner,
  idempotency,
  validate(orderSchema),
  orderController.createOrder,
);

// Get orders (different access based on role)
router.get('/', orderController.getOrders);

// Process order (simulate provider)
router.post('/:id/process', authorize('ADMIN'), orderController.processOrder);

// Refund order
router.post('/:id/refund', authorize('ADMIN'), orderController.refundOrder);

// Get single order
router.get('/:id', orderController.getOrder);

// Get order ledgers
router.get('/:id/ledgers', orderController.getOrderLedgers);

export { router as orderRouter };
