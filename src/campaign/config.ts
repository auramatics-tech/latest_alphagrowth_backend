import dotenv from 'dotenv';
import path from 'path';

// Load environment variables
dotenv.config();

// Use __dirname for Node.js CommonJS modules
const projectRoot = path.resolve(__dirname, '../../');

export const config = {
  batch: {
    size: parseInt(process.env.CAMPAIGN_BATCH_SIZE || '100', 10),
    concurrency: parseInt(process.env.CAMPAIGN_CONCURRENCY || '5', 10)
  },
  api: {
    linkedinUrl: process.env.LINKEDIN_URL || 'http://localhost:3000/',
    timeout: parseInt(process.env.API_TIMEOUT || '30000', 10)
  },
  limits: {
    defaultActionValue: 10,
    retryAttempts: parseInt(process.env.RETRY_ATTEMPTS || '3', 10),
    retryDelay: parseInt(process.env.RETRY_DELAY || '1000', 10)
  },
  log: {
    level: process.env.LOG_LEVEL || 'info',
    format: process.env.LOG_FORMAT || 'json'
  },
  paths: {
    root: projectRoot,
    logs: path.join(projectRoot, 'logs')
  }
};

export default config; 