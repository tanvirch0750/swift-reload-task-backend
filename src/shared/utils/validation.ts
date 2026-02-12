import Joi from 'joi';
import { createError } from './errorHandler';

export const orderSchema = Joi.object({
  amount: Joi.number().positive().required(),
  partnerId: Joi.string().uuid().optional(),
  metadata: Joi.object().optional(),
});

export const partnerSchema = Joi.object({
  name: Joi.string().required().min(2).max(100),
  email: Joi.string().email().required(),
  reservePercentage: Joi.number().min(0).max(100).default(10),
});

export const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required().min(6),
});

export const validate = (schema: Joi.Schema) => {
  return (req: any, res: any, next: any) => {
    const { error } = schema.validate(req.body, { abortEarly: false });

    if (error) {
      const messages = error.details.map((detail) => detail.message).join(', ');
      next(createError(messages, 400));
      return;
    }

    next();
  };
};
