import dotenv from 'dotenv';

dotenv.config();

export const config = {
  port: process.env.PORT || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',

  database: {
    url:
      process.env.DATABASE_URL ||
      'postgres://user:password@localhost:5432/wallet_db',
  },

  jwt: {
    secret:
      (process.env.JWT_SECRET as string) ||
      'your-very-secure-secret-key-change-this',
    expiresIn: process.env.JWT_EXPIRES_IN as string,
  },

  rateLimit: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // limit each IP to 100 requests per windowMs
  },

  idempotency: {
    headerKey: 'Idempotency-Key',
    ttl: 24 * 60 * 60 * 1000, // 24 hours in milliseconds
  },

  logs: {
    level: process.env.LOG_LEVEL || 'info',
    directory: process.env.LOG_DIR || 'logs',
  },
};
