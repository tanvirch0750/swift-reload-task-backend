import { Response, NextFunction } from 'express';
import crypto from 'crypto';
import { config } from '../config';
import { prisma } from '../utils/database';
import { createError } from '../utils/errorHandler';
import { AuthRequest } from './auth';

export const idempotency = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  // Only apply to POST, PUT, PATCH methods
  if (!['POST', 'PUT', 'PATCH'].includes(req.method)) {
    return next();
  }

  const idempotencyKey = req.header(config.idempotency.headerKey);

  if (!idempotencyKey) {
    return next();
  }

  try {
    // Create hash of the request
    const requestHash = crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          body: req.body,
          path: req.path,
          method: req.method,
          userId: req.user?.id,
        }),
      )
      .digest('hex');

    // Check if key exists
    const existingKey = await prisma.idempotencyKey.findUnique({
      where: { key: idempotencyKey },
    });

    if (existingKey) {
      // Check if request is the same
      if (existingKey.requestHash !== requestHash) {
        throw createError('Idempotency key conflict', 409);
      }

      // Return cached response
      res.status(200).json(existingKey.response);
      return;
    }

    // Store original JSON method
    const originalJson = res.json.bind(res);

    // Override res.json to capture response
    res.json = function (data: any) {
      // Store successful response
      if (res.statusCode >= 200 && res.statusCode < 300) {
        prisma.idempotencyKey
          .create({
            data: {
              key: idempotencyKey,
              requestHash,
              response: data,
              expiresAt: new Date(Date.now() + config.idempotency.ttl),
            },
          })
          .catch(console.error);
      }

      return originalJson(data);
    };

    next();
  } catch (error) {
    next(error);
  }
};
