import prisma from '../client';

// Controller function for handling campaign worker status updates
export async function handleStatusUpdate(req: any, res: any) {
  try {
    console.log(`📡 Received status update callback with ${req.body.statusUpdates?.length || 0} updates`);

    const { statusUpdates, campaignId } = req.body;

    if (!statusUpdates || !Array.isArray(statusUpdates)) {
      return res.status(400).json({
        success: false,
        error: 'statusUpdates array is required'
      });
    }

    if (statusUpdates.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'statusUpdates array cannot be empty'
      });
    }

    console.log(`🔄 Processing status updates for campaign: ${campaignId}`);

    // Validate each status update
    for (const update of statusUpdates) {
      if (!update.workerId || !update.status) {
        return res.status(400).json({
          success: false,
          error: 'Each status update must have workerId and status'
        });
      }

      if (!['success', 'failed'].includes(update.status)) {
        return res.status(400).json({
          success: false,
          error: 'Status must be either "success" or "failed"'
        });
      }
    }

    for (const update of statusUpdates) {

      // Process the status updates
      await prisma.campaignWorker.update({
        where: { id: update.workerId },
        data: {
          execution_status: 'completed',
          execution_cretirea: update.result,
          execution_result: (update.meta) ? JSON.stringify(update.meta || null) : null,
          executed_at: new Date(),
        },
      });
    
    }


    return res.status(200).json({
      success: true,
      message: 'Status update processed successfully'
    });

  } catch (error) {
    console.error('❌ Error processing status update callback:', error);
    return res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
}


// Health check function
export function healthCheck(req: any, res: any) {
  res.status(200).json({
    success: true,
    message: 'Campaign Worker API is healthy',
    timestamp: new Date().toISOString()
  });
} 