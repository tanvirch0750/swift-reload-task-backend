import express from 'express';
import { ledgerController } from './ledger.controller';
import { authenticate } from '../../shared/middleware/auth';

const router = express.Router();

// All ledger routes require authentication
router.use(authenticate);

router.get('/', ledgerController.getLedgers);

export { router as ledgerRouter };
