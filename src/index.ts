import type { Server } from 'http';
import * as cron from 'node-cron';

import app from './app';
import prisma from './client';
import config from './config/config';
import logger from './config/logger';
// import { runAllCampaignWorkers } from './campaign/campaignWorkerEngine';
// import { startAllCronJobs, stopAllCronJobs, setupGracefulShutdown } from './cron';
// import { runAllCampaignWorkers } from './campaign/workerEngine';
// import { checkRepliedMessage } from './campaign/messageReplied';

let server: Server;

const startServer = async (port: number) => {
  try {
    server = app.listen(port, () => {
      logger.info(`Listening to port ${port}`);
    });
    return true;
  } catch (error) {
    return false;
  }
};

// Cron job to run campaign workers every minute
const startCampaignCron = () => {
  logger.info('🕐 Setting up campaign worker cron job...');

  // Run every minute
  cron.schedule('* * * * *', async () => {
    const startTime = Date.now();
    logger.info(`🚀 [${new Date().toISOString()}] Starting scheduled campaign worker execution`);

    try {
      // await runAllCampaignWorkers();
      // await checkRepliedMessage()
      const duration = Date.now() - startTime;
      logger.info(`✅ [${new Date().toISOString()}] Campaign workers completed successfully in ${duration}ms`);
    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error(`❌ [${new Date().toISOString()}] Campaign worker error after ${duration}ms:`, error);
    }
  }, {
    scheduled : true,
    timezone: "America/New_York" // Adjust timezone as needed
  });

  logger.info('✅ Campaign worker cron job scheduled to run every minute');
};

prisma.$connect().then(async () => {
  logger.info('Connected to SQL Database');

  // Try the default port first
  let port = config.port;
  let serverStarted = await startServer(port);

  // If default port fails, try next ports
  while (!serverStarted && port < config.port + 10) {
    port++;
    serverStarted = await startServer(port);
  }

  if (!serverStarted) {
    logger.error('Could not start server on any port');
    process.exit(1);
  }

  // Start the campaign cron job after server starts successfully
  startCampaignCron();

  // Start all cron jobs (including LinkedIn inbox cron)
  // startAllCronJobs();

  // Setup graceful shutdown for cron jobs
//   setupGracefulShutdown();
});

const exitHandler = () => {
  if (server) {
    server.close(() => {
      logger.info('Server closed');
    //   stopAllCronJobs(); // Stop cron jobs before exit
      process.exit(1);
    });
  } else {
    // stopAllCronJobs(); // Stop cron jobs before exit
    process.exit(1);
  }
};

const unexpectedErrorHandler = (error: unknown) => {
  logger.error(error);
  exitHandler();
};

process.on('uncaughtException', unexpectedErrorHandler);
process.on('unhandledRejection', unexpectedErrorHandler);

process.on('SIGTERM', () => {
  logger.info('SIGTERM received');
  if (server) {
    server.close();
  }
});
