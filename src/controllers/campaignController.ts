import { Request, Response } from 'express';
import * as campaignEngine from '../campaign/campaignWorkerEngine';
import { PrismaClient } from '@prisma/client';
import { CAMPAIGN_FLOW_ACTONS } from '../config/constants';

const prisma = new PrismaClient();

// Run all active campaigns
export const runAllCampaigns = async (req: Request, res: Response): Promise<void> => {
  console.log('🚀 API: Starting runAllCampaigns...');

  try {
    await campaignEngine.runAllCampaignWorkers();

    res.json({
      success: true,
      message: 'All campaigns processed successfully',
      timestamp: new Date().toISOString()
    });

    console.log('✅ API: All campaigns completed successfully');
  } catch (error: any) {
    console.error('❌ API: Error running all campaigns:', error);

    res.status(500).json({
      success: false,
      error: 'Failed to run campaigns',
      message: error.message || 'Unknown error occurred',
      timestamp: new Date().toISOString()
    });
  }
};

// Run a specific campaign
export const runSpecificCampaign = async (req: Request, res: Response): Promise<void> => {
  const { campaignId } = req.params;
  console.log(`🎯 API: Starting specific campaign: ${campaignId}`);

  try {
    // Fetch the campaign
    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId }
    });

    if (!campaign) {
      res.status(404).json({
        success: false,
        error: 'Campaign not found',
        campaignId: campaignId,
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (campaign.status !== 'active') {
      res.status(400).json({
        success: false,
        error: 'Campaign is not active',
        campaignId: campaignId,
        status: campaign.status,
        timestamp: new Date().toISOString()
      });
      return;
    }

    await campaignEngine.runCampaignWorker(campaign);

    res.json({
      success: true,
      message: `Campaign ${campaignId} processed successfully`,
      campaignId: campaignId,
      campaignName: campaign.name,
      timestamp: new Date().toISOString()
    });

    console.log(`✅ API: Campaign ${campaignId} completed successfully`);
  } catch (error: any) {
    console.error(`❌ API: Error running campaign ${campaignId}:`, error);

    res.status(500).json({
      success: false,
      error: 'Failed to run campaign',
      campaignId: campaignId,
      message: error.message || 'Unknown error occurred',
      timestamp: new Date().toISOString()
    });
  }
};

// Handle status updates from LinkedIn scraper (callback endpoint)
export const bhandleStatusUpdate = async (req: Request, res: Response): Promise<void> => {
  console.log('📡 API: Received status update callback');

  try {
    console.log(req.body)
    const { campaignId, statusUpdates, batchType, batchId } = req.body;

    if (!statusUpdates || !Array.isArray(statusUpdates)) {
      res.status(400).json({
        success: false,
        error: 'Invalid request format',
        message: 'statusUpdates must be an array',
        timestamp: new Date().toISOString()
      });
      return;
    }

    console.log(`📊 Processing ${statusUpdates.length} status updates for campaign ${campaignId}`);

    const results = {
      success: true,
      updated: 0,
      errors: [] as any[]
    };
    console.log("statusUpdates----------", statusUpdates);

    for (const update of statusUpdates) {
      try {
        console.log(`🔄 Updating worker ${update.workerId} with status: ${update.status} update------`, update);

        const worker = await prisma.campaignWorker.findUnique({
          where: { id: update.workerId }
        });

        if (!worker) {
          console.log(`❌ Worker ${update.workerId} not found`);
          results.errors.push({ workerId: update.workerId, error: 'Worker not found' });
          continue;
        }

        if (update.status === 'success') {
          // Check if this is a relation check update for action_invitation workers
          const isRelationCheckUpdate = update.batchType === 'relation_check' ||
            update.profile_url ||
            (worker.type === 'action_invitation' &&
              ['inviteAccepted', 'inviteNotAccepted', 'invitePending', 'already_connected'].includes(update.result || ''));
          console.log(['inviteAccepted', 'inviteNotAccepted', 'invitePending', 'already_connected'].includes(update.result || ''));

          console.log(`🔍 DEBUG: Worker ${update.workerId} analysis:`);
          console.log(`  - Worker type: ${worker.type}`);
          console.log(`  - Update result: ${update.result}`);
          console.log(`  - Update batchType: ${update.batchType}`);
          console.log(`  - Update profile_url: ${update.profile_url}`);
          console.log(`  - Is relation check update: ${isRelationCheckUpdate}`);

          if (isRelationCheckUpdate) {
            console.log(`🔗 Processing relation check update for action_invitation worker ${update.workerId} with result: ${update.result}`);

            // Update worker with actual relation result
            await prisma.campaignWorker.update({
              where: { id: update.workerId },
              data: {
                execution_status: 'completed',
                execution_cretirea: update.result || 'relation_checked', // Use actual LinkedIn result
                execution_result: update.meta ? JSON.stringify(update.meta) : null,
                executed_at: new Date(),
              },
            });

            console.log(`✅ action_invitation worker ${update.workerId} updated with actual result: ${update.result}`);

            // Immediately create next nodes based on the relation check result
            try {
              const updatedWorker = await prisma.campaignWorker.findUnique({
                where: { id: update.workerId }
              });

              if (updatedWorker) {
                console.log(`🚀 Immediately creating next nodes for relation check result: ${updatedWorker.execution_cretirea}`);

                // Call the enqueue function directly
                await campaignEngine.enqueueNextWorkersFromResult(updatedWorker);

                // Mark as processed
                await prisma.campaignWorker.update({
                  where: { id: update.workerId },
                  data: { next_node_added: 'added' }
                });

                console.log(`✅ Next nodes created immediately for relation check worker ${update.workerId}`);
              }
            } catch (nextNodeError) {
              console.error(`❌ Error creating next nodes for relation check worker ${update.workerId}:`, nextNodeError);

              // Mark as failed to avoid reprocessing
              await prisma.campaignWorker.update({
                where: { id: update.workerId },
                data: { next_node_added: 'failed' }
              });
            }

          } else {
            // Regular worker completion
            await prisma.campaignWorker.update({
              where: { id: update.workerId },
              data: {
                execution_status: 'completed',
                execution_cretirea: update.result || 'completed',
                execution_result: update.meta ? JSON.stringify(update.meta) : null,
                executed_at: new Date(),
                next_node_added: 'pending', // Mark for next node processing by campaign engine
              },
            });

            console.log(`✅ Worker ${update.workerId} marked as completed with next_node_added: 'pending'`);
          }
          console.log("update.meta?.messageDetails ---", update.meta?.messageDetails);

          // Create inbox entry for successful actions
          const campaign = await prisma.campaign.findUnique({ where: { id: worker.campaign_id } });
          if (campaign && campaign.created_by) {
            const inboxType = getInboxTypeForAction(worker.type);
            await prisma.inbox.create({
              data: {
                from: campaign.created_by,
                to: worker.lead_id,
                type: inboxType,
                message: update.meta?.messageDetails ? JSON.stringify(update.meta.messageDetails) : null
              },
            });
            console.log(`📥 Inbox entry created for ${worker.type}`);
          }

        } else {
          // Mark worker as failed
          await prisma.campaignWorker.update({
            where: { id: update.workerId },
            data: {
              execution_status: 'failed',
              execution_cretirea: update.result || 'failed',
              execution_result: update.meta ? JSON.stringify(update.meta) : null,
              executed_at: new Date(),
              next_node_added: 'not_applicable', // No next nodes for failed workers
            },
          });
          console.log(`❌ Worker ${update.workerId} marked as failed`);
        }

        results.updated++;
        console.log(`✅ Worker ${update.workerId} updated successfully`);

      } catch (error) {
        console.error(`❌ Error updating worker ${update.workerId}:`, error);
        results.errors.push({ workerId: update.workerId, error: error });
        results.success = false;
      }
    }

    res.json({
      success: results.success,
      message: `Updated ${results.updated} workers, next nodes will be processed by campaign engine`,
      updated: results.updated,
      errors: results.errors,
      campaignId: campaignId,
      timestamp: new Date().toISOString()
    });

    console.log(`✅ API: Status update completed - ${results.updated}/${statusUpdates.length} updated, campaign engine will handle next nodes`);

  } catch (error: any) {
    console.error('❌ API: Error handling status update:', error);

    res.status(500).json({
      success: false,
      error: 'Failed to update worker statuses',
      message: error.message || 'Unknown error occurred',
      timestamp: new Date().toISOString()
    });
  }
};


export const handleStatusUpdate = async (req: Request, res: Response): Promise<void> => {
  console.log('📡 API: Received status update callback');

  try {
    console.log(req.body)
    const { campaignId, statusUpdates, batchType, batchId } = req.body;

    if (!statusUpdates || !Array.isArray(statusUpdates)) {
      res.status(400).json({
        success: false,
        error: 'Invalid request format',
        message: 'statusUpdates must be an array',
        timestamp: new Date().toISOString()
      });
      return;
    }

    console.log(`📊 Processing ${statusUpdates.length} status updates for campaign ${campaignId}`);

    const results = {
      success: true,
      updated: 0,
      errors: [] as any[]
    };
    console.log("statusUpdates----------", statusUpdates);

    for (const update of statusUpdates) {
      try {
        console.log(`🔄 Updating worker ${update.workerId} with status: ${update.status} update------`, update);

        const worker = await prisma.campaignWorker.findUnique({
          where: { id: update.workerId }
        });

        if (!worker) {
          console.log(`❌ Worker ${update.workerId} not found`);
          results.errors.push({ workerId: update.workerId, error: 'Worker not found' });
          continue;
        }

        if (update.status === 'success') {
          // Check if this is a relation check update for action_invitation workers

          console.log(`🔍 DEBUG: Worker ${update.workerId} analysis:`);
          console.log(`  - Worker type: ${worker.type}`);
          console.log(`  - Update result: ${update.result}`);
          console.log(`  - Update batchType: ${update.batchType}`);
          console.log(`  - Update profile_url: ${update.profile_url}`);


          // Regular worker completion
          await prisma.campaignWorker.update({
            where: { id: update.workerId },
            data: {
              execution_status: 'completed',
              execution_cretirea: update.result || 'completed',
              execution_result: update.meta ? JSON.stringify(update.meta) : null,
              executed_at: new Date(),
              next_node_added: 'pending', // Mark for next node processing by campaign engine
            },
          });



          // Create inbox entry for successful actions
          const campaign = await prisma.campaign.findUnique({ where: { id: worker.campaign_id } });
          if (campaign && campaign.created_by) {
            const inboxType = getInboxTypeForAction(worker.type);
            await prisma.inbox.create({
              data: {
                from: campaign.created_by,
                identity_id: worker.campaign_identity_id,
                to: worker.lead_id,
                type: inboxType,
                message: update.meta?.messageDetails ? JSON.stringify(update.meta.messageDetails) : null
              },
            });
            console.log(`📥 Inbox entry created for ${worker.type}`);
          }

        } else {
          // Mark worker as failed
          await prisma.campaignWorker.update({
            where: { id: update.workerId },
            data: {
              execution_status: 'failed',
              execution_cretirea: update.result || 'failed',
              execution_result: update.meta ? JSON.stringify(update.meta) : null,
              executed_at: new Date(),
              next_node_added: 'not_applicable', // No next nodes for failed workers
            },
          });
          console.log(`❌ Worker ${update.workerId} marked as failed`);
        }

        results.updated++;
        console.log(`✅ Worker ${update.workerId} updated successfully`);

      } catch (error) {
        console.error(`❌ Error updating worker ${update.workerId}:`, error);
        results.errors.push({ workerId: update.workerId, error: error });
        results.success = false;
      }
    }

    res.json({
      success: results.success,
      message: `Updated ${results.updated} workers, next nodes will be processed by campaign engine`,
      updated: results.updated,
      errors: results.errors,
      campaignId: campaignId,
      timestamp: new Date().toISOString()
    });

    console.log(`✅ API: Status update completed - ${results.updated}/${statusUpdates.length} updated, campaign engine will handle next nodes`);

  } catch (error: any) {
    console.error('❌ API: Error handling status update:', error);

    res.status(500).json({
      success: false,
      error: 'Failed to update worker statuses',
      message: error.message || 'Unknown error occurred',
      timestamp: new Date().toISOString()
    });
  }
};

export const handleReplyMessage = async (req: Request, res: Response): Promise<void> => {
  console.log('📡 API: Received status update callback');

  try {
    console.log(req.body)
    const { campaignId, statusUpdates, batchType, batchId } = req.body;

    if (!statusUpdates || !Array.isArray(statusUpdates)) {
      res.status(400).json({
        success: false,
        error: 'Invalid request format',
        message: 'statusUpdates must be an array',
        timestamp: new Date().toISOString()
      });
      return;
    }

    console.log(`📊 Processing ${statusUpdates.length} status updates for campaign ${campaignId}`);

    const results = {
      success: true,
      updated: 0,
      errors: [] as any[]
    };
    console.log("statusUpdates----------", statusUpdates);

    for (const update of statusUpdates) {
      try {
        console.log(`🔄 Updating worker ${update.workerId} with status: ${update.status} update------`, update);

        const inbox = await prisma.inbox.findUnique({
          where: { id: update.workerId }
        });

        if (!inbox) {
          console.log(`❌ Worker ${update.workerId} not found`);
          results.errors.push({ workerId: update.workerId, error: 'Worker not found' });
          continue;
        }

        if (update.status === 'success') {
          // Check if this is a relation check update for action_invitation workers

          console.log(`🔍 DEBUG: Worker ${update.workerId} analysis:`);
          console.log(`  - Worker type: ${inbox.type}`);
          console.log(`  - Update result: ${update.result}`);
          console.log(`  - Update batchType: ${update.batchType}`);
          console.log(`  - Update profile_url: ${update.profile_url}`);



          const latestReply = await prisma.inbox.findFirst({
            where: { type: "reply_message", identity_id: inbox?.identity_id },
            orderBy: { created_at: "desc" },
          });
          console.log("latest---------", latestReply);

          if (latestReply?.message && JSON.parse(latestReply?.message)) {
            if (JSON.parse(latestReply?.message as any)?.message == update.meta?.replyMessage) {
              console.log("skip-----");

              continue;
            }

          }

console.log("inbox---33",inbox);

          await prisma.inbox.create({
            data: {
              from: inbox.to,
              identity_id: inbox.identity_id,
              to: inbox.user_id || "",
              type: "reply_message",
              message: JSON.stringify({ message: update.meta?.replyMessage })
            },
          });
console.log("ppp=====");

          const existingEntry = await prisma.message_replied_leads.findFirst({
            where: {
              user_id: inbox.user_id || "",
              identity_id: inbox.identity_id || "",
              lead_id: inbox.to || ""
            }
          });

          if (!existingEntry) {
            console.log("ppp=====1");
            await prisma.message_replied_leads.create({
              data: {
                user_id: inbox.user_id || "",
                identity_id: inbox.identity_id || "",
                lead_id: inbox.to || ""
              }
            });
          }

          console.log("ppppppppppppppppppp");

          await prisma.userLeads.update({
            where: {
              user_id_lead_id: {
                user_id: inbox.user_id || "",
                lead_id: inbox.to || "",
              }
            },
            data: {
              has_replied: true
            }
          })

          await prisma.inbox.update({
            where: { id: inbox.id },
            data: {
              has_replied: true
            },
          })
          // console.log(`📥 Inbox entry created for ${worker.type}`);
          // }

        } else {

        }

        results.updated++;
        console.log(`✅ Worker ${update.workerId} updated successfully`);

      } catch (error) {
        console.error(`❌ Error updating worker ${update.workerId}:`, error);
        results.errors.push({ workerId: update.workerId, error: error });
        results.success = false;
      }
    }

    res.json({
      success: results.success,
      message: `Updated ${results.updated} workers, next nodes will be processed by campaign engine`,
      updated: results.updated,
      errors: results.errors,
      campaignId: campaignId,
      timestamp: new Date().toISOString()
    });

    console.log(`✅ API: Status update completed - ${results.updated}/${statusUpdates.length} updated, campaign engine will handle next nodes`);

  } catch (error: any) {
    console.error('❌ API: Error handling status update:', error);

    res.status(500).json({
      success: false,
      error: 'Failed to update worker statuses',
      message: error.message || 'Unknown error occurred',
      timestamp: new Date().toISOString()
    });
  }
};

export const handleEmailStatus = async (req: Request, res: Response): Promise<void> => {
  console.log('📡 API: Received status update callback mail');

  try {

    const { campaignId, workerId, leadId } = req.params;

    try {

      const worker = await prisma.campaignWorker.findFirst({
        where: { previous_worker_id: workerId }
      });

      if (!worker) {

        return;
      }



      // Regular worker completion
      await prisma.campaignWorker.update({
        where: { id: worker.id },
        data: {
          execution_status: 'completed',
          execution_cretirea: CAMPAIGN_FLOW_ACTONS.condition_open_email,
          execution_result: null,
          executed_at: new Date(),
          next_node_added: 'pending',
        },
      });



      // Create inbox entry for successful actions
      const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
      if (campaign && campaign.created_by) {
        const inboxType = getInboxTypeForAction(worker.type);
        await prisma.inbox.create({
          data: {
            from: campaign.created_by,
            identity_id: worker.campaign_identity_id,
            to: worker.lead_id,
            type: inboxType,
            message: null
          },
        });
        console.log(`📥 Inbox eni entry created for ${worker.type}`);
      }

    } catch (error) {


    }


    res.json({
      success: "success",
      message: `Updated  workers, next nodes will be processed by campaign engine`,

      timestamp: new Date().toISOString()
    });

  } catch (error: any) {
    console.error('❌ API: Error handling status update:', error);

    res.status(500).json({
      success: false,
      error: 'Failed to update worker statuses',
      message: error.message || 'Unknown error occurred',
      timestamp: new Date().toISOString()
    });
  }
};




// Helper function to get inbox type for action
function getInboxTypeForAction(actionType: string): string {
  switch (actionType) {
    case 'action_visit_profile':
      return 'profile_enriched';
    case 'action_invitation':
      return 'relation_request_sent';
    case 'action_send_message':
      return 'linkedin_message_sent';
    case 'linkedinFollowLead':
      return 'linkedin_follow_sent';
    default:
      return actionType
    // return 'action_completed';
  }
}

// Get campaign status and statistics
export const getCampaignStatus = async (req: Request, res: Response): Promise<void> => {
  const { campaignId } = req.params;
  console.log(`📊 API: Getting campaign status for: ${campaignId}`);

  try {
    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId }
    });

    if (!campaign) {
      res.status(404).json({
        success: false,
        error: 'Campaign not found',
        campaignId: campaignId,
        timestamp: new Date().toISOString()
      });
      return;
    }

    // Get worker statistics
    const workerStats = await prisma.campaignWorker.groupBy({
      by: ['execution_status'],
      where: { campaign_id: campaignId },
      _count: true
    });

    const stats = {
      pending: 0,
      processing: 0,
      completed: 0,
      failed: 0
    };

    workerStats.forEach(stat => {
      if (stat.execution_status in stats) {
        stats[stat.execution_status as keyof typeof stats] = stat._count;
      }
    });

    // Get recent workers
    const recentWorkers = await prisma.campaignWorker.findMany({
      where: { campaign_id: campaignId },
      orderBy: { execution_time: 'desc' },
      take: 10,
      select: {
        id: true,
        type: true,
        execution_status: true,
        execution_time: true,
        executed_at: true,
        execution_cretirea: true
      }
    });

    res.json({
      success: true,
      campaign: {
        id: campaign.id,
        name: campaign.name,
        status: campaign.status,
        created_by: campaign.created_by,
        created_at: campaign.created_at
      },
      statistics: {
        total: Object.values(stats).reduce((sum, count) => sum + count, 0),
        ...stats
      },
      recentWorkers: recentWorkers,
      timestamp: new Date().toISOString()
    });

    console.log(`✅ API: Campaign status retrieved for ${campaignId}`);
  } catch (error: any) {
    console.error(`❌ API: Error getting campaign status for ${campaignId}:`, error);

    res.status(500).json({
      success: false,
      error: 'Failed to get campaign status',
      campaignId: campaignId,
      message: error.message || 'Unknown error occurred',
      timestamp: new Date().toISOString()
    });
  }
};

export const getCampaignDetail = async (req: Request, res: Response): Promise<void> => {
  const { campaignId } = req.params;
  console.log(`📊 API: Getting campaign status for: ${campaignId}`);

  try {
    const campaign = await prisma.campaign.findFirst({
      where: { id: campaignId }
    });

    if (!campaign) {
      res.status(404).json({
        success: false,
        error: 'Campaign not found',
        campaignId: campaignId,
        timestamp: new Date().toISOString()
      });
      return;
    }






    res.json({
      success: true,
      data: {
        ...campaign

      }

    });

    console.log(`✅ API: Campaign status retrieved for ${campaignId}`);
  } catch (error: any) {
    console.error(`❌ API: Error getting campaign status for ${campaignId}:`, error);

    res.status(500).json({
      success: false,
      error: 'Failed to get campaign status',
      campaignId: campaignId,
      message: error.message || 'Unknown error occurred',
      timestamp: new Date().toISOString()
    });
  }
};


// Health check endpoint
export const healthCheck = async (req: Request, res: Response): Promise<void> => {
  try {
    res.json({
      success: true,
      message: 'Campaign service is healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime()
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: 'Health check failed',
      message: error.message || 'Unknown error occurred',
      timestamp: new Date().toISOString()
    });
  }
};

// Handle inbox updates from LinkedIn scraper (messages)
export const handleInboxUpdate = async (req: Request, res: Response): Promise<void> => {
  console.log('📨 API: Received inbox update callback');

  // Log request size for debugging
  const requestSize = JSON.stringify(req.body).length;
  console.log(`📊 Request payload size: ${requestSize} bytes (${(requestSize / 1024).toFixed(2)} KB)`);

  try {
    const { campaignId, messages, timestamp, status } = req.body;

    if (!messages || !Array.isArray(messages)) {
      res.status(400).json({
        success: false,
        error: 'Invalid request format',
        message: 'messages must be an array',
        requestSize: `${requestSize} bytes`,
        timestamp: new Date().toISOString()
      });
      return;
    }

    console.log(`📨 Processing ${messages.length} messages for campaign ${campaignId}`);
    console.log(`📊 Average message size: ${(requestSize / messages.length).toFixed(2)} bytes per message`);

    const results = {
      success: true,
      processed: 0,
      errors: [] as any[]
    };

    for (const message of messages) {
      try {
        console.log(`📝 Processing message from ${message.leadName} (${message.leadId}) to ${message.connectionId}`);

        // Create inbox entry based on the message structure
        const inboxEntry = await prisma.inbox.create({
          data: {
            from: message.fromId,

            to: message.toId,
            type: getInboxTypeFromDirection(message.direction),
            message: JSON.stringify({
              leadId: message.leadId,
              leadName: message.leadName,
              connectionId: message.connectionId,
              sender: message.sender,
              direction: message.direction,
              datetime: message.datetime,
              message: message.message,
              timestamp: message.timestamp,
              campaignId: campaignId,
              messageId: message.messageId,
              messageType: message.messageType // Include messageType in the JSON message
            }),
            message_id: message.messageId, // Generate unique message ID
            message_type: 'mail'
          }
        });

        console.log(`✅ Inbox entry created: ${inboxEntry.id} for message from ${message.leadName}`);
        results.processed++;

      } catch (error: any) {
        console.error(`❌ Error processing message from ${message.leadId}:`, error);
        results.errors.push({
          leadId: message.leadId,
          error: error.message || 'Unknown error'
        });
        results.success = false;
      }
    }

    res.json({
      success: results.success,
      message: `Processed ${results.processed}/${messages.length} messages`,
      campaignId: campaignId,
      processed: results.processed,
      errors: results.errors,
      timestamp: new Date().toISOString()
    });

    console.log(`📊 Inbox update complete: ${results.processed}/${messages.length} processed, ${results.errors.length} errors`);

  } catch (error: any) {
    console.error('❌ API: Error handling inbox update:', error);

    res.status(500).json({
      success: false,
      error: 'Failed to process inbox update',
      message: error.message || 'Unknown error occurred',
      timestamp: new Date().toISOString()
    });
  }
};

// Helper function to determine inbox type from message direction
function getInboxTypeFromDirection(direction: string): string {
  switch (direction) {
    case 'lead_to_connection':
      return 'linkedin_message_received';
    case 'connection_to_lead':
      return 'linkedin_message_sent';
    default:
      return 'linkedin_message';
  }
}
