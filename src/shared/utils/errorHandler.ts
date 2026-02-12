import { Request, Response, NextFunction } from 'express';
import { logger } from './logger';

export interface AppError extends Error {
  statusCode?: number;
  isOperational?: boolean;
}

export const createError = (
  message: string,
  statusCode: number = 500,
  isOperational: boolean = true,
): AppError => {
  const error = new Error(message) as AppError;
  error.statusCode = statusCode;
  error.isOperational = isOperational;
  return error;
};

export const errorHandler = (
  err: AppError,
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  const { statusCode = 500, message, stack } = err;

  logger.error('Error:', {
    message,
    statusCode,
    stack,
    path: req.path,
    method: req.method,
    ip: req.ip,
  });

  res.status(statusCode).json({
    success: false,
    error: {
      message:
        process.env.NODE_ENV === 'production' && statusCode === 500
          ? 'Internal server error'
          : message,
      ...(process.env.NODE_ENV === 'development' && { stack }),
    },
  });
};
