import express from 'express';
import { userController } from './user.controller';
import { authenticate, authorize } from '../../shared/middleware/auth';
import { validate } from '../../shared/utils/validation';
import { loginSchema } from '../../shared/utils/validation';

const router = express.Router();

// Public routes
router.post('/login', validate(loginSchema), userController.login);

// Protected routes
router.use(authenticate);

router.get('/profile', userController.getProfile);
router.put('/profile', userController.updateProfile);

// Admin only routes
router.get('/', authorize('ADMIN'), userController.getAllUsers);
router.get('/:id', authorize('ADMIN'), userController.getUserById);
router.delete('/:id', authorize('ADMIN'), userController.deleteUser);

export { router as userRouter };
