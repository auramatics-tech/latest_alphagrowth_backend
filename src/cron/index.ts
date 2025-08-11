import { startLinkedInInboxCron, stopLinkedInInboxCron } from './linkedinInboxCron';

// Start all cron jobs
export function startAllCronJobs(): void {
  console.log('🕐 Starting all cron jobs...');
  
  try {
    // Start LinkedIn inbox cron
    startLinkedInInboxCron();
    
    console.log('✅ All cron jobs started successfully');
  } catch (error) {
    console.error('❌ Error starting cron jobs:', error);
  }
}

// Stop all cron jobs
export function stopAllCronJobs(): void {
  console.log('🛑 Stopping all cron jobs...');
  
  try {
    // Stop LinkedIn inbox cron
    stopLinkedInInboxCron();
    
    console.log('✅ All cron jobs stopped successfully');
  } catch (error) {
    console.error('❌ Error stopping cron jobs:', error);
  }
}

// Graceful shutdown handler
export function setupGracefulShutdown(): void {
  const gracefulShutdown = (signal: string) => {
    console.log(`\n📡 Received ${signal}, shutting down gracefully...`);
    stopAllCronJobs();
    process.exit(0);
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
} 