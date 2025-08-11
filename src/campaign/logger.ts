import winston from 'winston';
import config from './config';
import path from 'path';
import fs from 'fs';

// Ensure logs directory exists
const logsDir = path.join(process.cwd(), 'logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// Define custom log levels
const levels = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  debug: 4,
};

// Define colors for each level
const colors = {
  error: 'red',
  warn: 'yellow',
  info: 'green',
  http: 'magenta',
  debug: 'blue',
};

// Tell winston to use these colors
winston.addColors(colors);

// Create a format for masking sensitive information
const maskSensitiveInfo = winston.format((info) => {
  if (typeof info.email === 'string') {
    const parts = info.email.split('@');
    if (parts.length === 2) {
      const [name, domain] = parts;
      info.email = `${name.substring(0, 2)}***@${domain}`;
    }
  }
  
  if (info.password) {
    info.password = '******';
  }
  
  return info;
});

// Define the format for logs
const format = winston.format.combine(
  maskSensitiveInfo(),
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss:ms' }),
  winston.format.printf(
    (info) => `${info.timestamp} ${info.level}: ${info.message}`
  ),
  config.log.format === 'json' 
    ? winston.format.json() 
    : winston.format.simple()
);

// Define which transports to use based on environment
const transports = [
  new winston.transports.Console({
    format: winston.format.combine(
      winston.format.colorize({ all: true }),
      winston.format.simple()
    ),
  }),
  new winston.transports.File({
    filename: path.join(logsDir, 'error.log'),
    level: 'error',
  }),
  new winston.transports.File({ 
    filename: path.join(logsDir, 'campaign-worker.log') 
  }),
];

// Create the logger instance
const logger = winston.createLogger({
  level: config.log.level,
  levels,
  format,
  transports,
});

export default logger; 