import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import { config } from '../config';

const { combine, timestamp, printf, colorize, json } = winston.format;

// Custom format for console (human readable)
const consoleFormat = printf(({ level, message, timestamp, ...meta }) => {
  return `${timestamp} ${level}: ${message} ${
    Object.keys(meta).length ? JSON.stringify(meta, null, 2) : ''
  }`;
});

// Create transports
const transports: winston.transport[] = [
  // Console transport
  new winston.transports.Console({
    format: combine(colorize(), timestamp(), consoleFormat),
    level: config.nodeEnv === 'production' ? 'info' : 'debug',
  }),
];

if (config.nodeEnv === 'production') {
  // File transport for production
  transports.push(
    new DailyRotateFile({
      filename: `${config.logs.directory}/application-%DATE%.log`,
      datePattern: 'YYYY-MM-DD',
      zippedArchive: true,
      maxSize: '20m',
      maxFiles: '14d',
      format: combine(timestamp(), json()),
      level: config.logs.level,
    }) as winston.transport,
  );

  // Error log file
  transports.push(
    new DailyRotateFile({
      filename: `${config.logs.directory}/error-%DATE%.log`,
      datePattern: 'YYYY-MM-DD',
      zippedArchive: true,
      maxSize: '20m',
      maxFiles: '14d',
      format: combine(timestamp(), json()),
      level: 'error',
    }) as winston.transport,
  );
}

// Create logger instance
export const logger = winston.createLogger({
  level: config.logs.level,
  format: combine(timestamp(), json()),
  transports,
  exceptionHandlers: [
    new winston.transports.File({
      filename: `${config.logs.directory}/exceptions.log`,
    }),
  ],
  rejectionHandlers: [
    new winston.transports.File({
      filename: `${config.logs.directory}/rejections.log`,
    }),
  ],
});
