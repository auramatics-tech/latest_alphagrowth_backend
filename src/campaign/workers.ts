import { PrismaClient } from '@prisma/client';
import logger from './logger';
import config from './config';
import { CampaignData, EdgeData, NodeData, WorkerData } from './types';
import { evaluateCondition, runNodeAction } from './actions';
import { 
  enqueueWorker, 
  getNodeDetails, 
  getStartOfDay, 
  getStartOfTomorrow, 
  markWorkerAsCompleted, 
  markWorkerAsFailed,
  safeJsonParse,
  detectCycle
} from './utils';

const prisma = new PrismaClient();

/**
 * Run all active campaign workers in batches
 */
export async function runAllCampaignWorkers(): Promise<void> {
  try {
    const startTime = new Date();
    logger.info('Starting campaign worker execution', {
      timestamp: startTime,
      batchSize: config.batch.size,
      concurrency: config.batch.concurrency
    });
    
    let offset = 0;
    let hasMore = true;
    let totalCampaignsProcessed = 0;
    let totalWorkersProcessed = 0;
    let failedCampaigns = 0;

    while (hasMore) {
      const batchStartTime = new Date();
      const activeCampaigns = await prisma.campaign.findMany({
        where: {
          status: 'active',
        },
        skip: offset,
        take: config.batch.size,
      });

      hasMore = activeCampaigns.length === config.batch.size;
      offset += config.batch.size;

      logger.info(`Processing batch of campaigns`, {
        batchSize: activeCampaigns.length,
        offset,
        hasMore,
        batchStartTime
      });

      // Process campaigns in parallel with a concurrency limit
      const campaignChunks = [];
      for (let i = 0; i < activeCampaigns.length; i += config.batch.concurrency) {
        campaignChunks.push(activeCampaigns.slice(i, i + config.batch.concurrency));
      }

      for (const chunk of campaignChunks) {
        const chunkStartTime = new Date();
        await Promise.all(
          chunk.map(async (campaign) => {
            try {
              logger.info(`Processing campaign`, {
                campaignId: campaign.id,
                campaignName: campaign.name,
                startTime: chunkStartTime
              });

              await runCampaignWorker({
                id: campaign.id,
                name: campaign.name || '',
                status: campaign.status as CampaignData['status'],
                created_by: campaign.created_by || '',
                created_at: campaign.created_at,
                updated_at: campaign.updated_at
              });
              totalCampaignsProcessed++;

              logger.info(`Campaign processed successfully`, {
                campaignId: campaign.id,
                campaignName: campaign.name,
                duration: new Date().getTime() - chunkStartTime.getTime()
              });
            } catch (error) {
              failedCampaigns++;
              logger.error(`Error processing campaign`, {
                campaignId: campaign.id,
                campaignName: campaign.name,
                error: (error as Error).message,
                stack: (error as Error).stack,
                duration: new Date().getTime() - chunkStartTime.getTime()
              });
            }
          })
        );

        logger.info(`Chunk processing completed`, {
          chunkSize: chunk.length,
          duration: new Date().getTime() - chunkStartTime.getTime()
        });
      }

      logger.info(`Batch processing completed`, {
        batchDuration: new Date().getTime() - batchStartTime.getTime(),
        totalCampaignsProcessed,
        failedCampaigns
      });
    }

    const endTime = new Date();
    logger.info('Campaign worker execution completed', {
      totalDuration: endTime.getTime() - startTime.getTime(),
      totalCampaignsProcessed,
      totalWorkersProcessed,
      failedCampaigns,
      startTime,
      endTime
    });

  } catch (error) {
    logger.error('Critical error in campaign worker execution', {
      error: (error as Error).message,
      stack: (error as Error).stack,
      timestamp: new Date()
    });
    throw error;
  }
}

/**
 * Ensure campaign has started by finding first node and enqueueing leads
 */
async function ensureCampaignStarted(campaignId: string): Promise<void> {
  try {
    logger.info(`Ensuring campaign ${campaignId} is started`);
    
    // Get all nodes and edges for this campaign
    const nodes = await prisma.campaignNodes.findMany({ 
      where: { campaign_id: campaignId } 
    });
    
    const edges = await prisma.campaignNodesEdges.findMany({ 
      where: { campaign_id: campaignId } 
    });

    if (nodes.length === 0) {
      logger.warn(`Campaign ${campaignId} has no nodes, skipping`);
      return;
    }

    // Find start node (node with no incoming edges)
    const incoming = new Set(edges.map((e: any) => e.target_node_id));
    const startNode = nodes.find((n: any) => !incoming.has(n.id));
    
    if (!startNode) {
      logger.warn(`Campaign ${campaignId} has no start node, skipping`);
      return;
    }

    // Find the first non-condition next node
    const outgoingEdges = edges.filter((e: any) => e.source_node_id === startNode.id);
    const nextNode = outgoingEdges
      .map((e: any) => nodes.find((n: any) => n.id === e.target_node_id))
      .find((n: any) => n && n.node_type !== 'condition');

    const actionType = nextNode?.type || startNode.type;
    
    // Get campaign identities
    const campaignIdentities = await prisma.campaignIdentities.findMany({
      where: { 
        campaign_id: campaignId,
        deleted_at: null
      },
    });

    if (campaignIdentities.length === 0) {
      logger.info(`Campaign ${campaignId} has no identities, skipping`);
      return;
    }

    const today = getStartOfDay();
    const tomorrow = getStartOfTomorrow();

    // For each identity, check action limits and enqueue leads
    for (const identity of campaignIdentities) {
      // Check action limits for this identity and action type
      const limitRow = await prisma.action_limits.findUnique({
        where: {
          identity_id_key: {
            identity_id: identity.identity_id,
            key: actionType,
          },
        },
      });

      // Get limit value or use default
      let limit = limitRow?.value ?? config.limits.defaultActionValue;
      
      // Count actions used today
      const used = await prisma.campaignWorker.count({
        where: {
          campaign_identity_id: identity.identity_id,
          type: actionType,
          OR: [
            { executed_at: { gte: today } },
            {
              execution_status: 'pending',
              execution_time: { gte: today, lt: tomorrow }
            }
          ]
        },
      });

      const remaining = Math.max(0, limit - used);
      
      if (remaining <= 0) {
        logger.info(
          `Identity ${identity.identity_id} reached limit for action ${actionType}: ` +
          `${used}/${limit}, skipping`
        );
        continue;
      }

      // Get leads that haven't been started yet for this campaign and identity
      const startedLeadIds = await prisma.campaignWorker.findMany({
        where: {
          campaign_id: campaignId,
          campaign_identity_id: identity.identity_id,
        },
        select: { lead_id: true },
      });

      const startedIds = startedLeadIds.map(w => w.lead_id);

      const leads = await prisma.leads.findMany({
        where: {
          id: {
            notIn: startedIds,
          },
          deleted_at: null
        },
        take: remaining,
      });

      logger.info(`Enqueueing ${leads.length} leads for campaign ${campaignId}, identity ${identity.identity_id}`);

      // Create workers for each lead
      for (const lead of leads) {
        await prisma.campaignWorker.create({
          data: {
            campaign_id: campaignId,
            campaign_identity_id: identity.identity_id,
            lead_id: lead.id,
            execution_node: String(nextNode?.id || startNode.id),
            type: actionType,
            execution_cretirea: null,
            execution_time: new Date(),
            execution_status: 'pending',
          },
        });
      }
    }
  } catch (error) {
    logger.error(`Error starting campaign ${campaignId}: ${(error as Error).message}`);
    throw error;
  }
}

/**
 * Run a single campaign's pending workers
 */
export async function runCampaignWorker(campaign: CampaignData): Promise<void> {
  const campaignStartTime = new Date();
  let totalWorkersProcessed = 0;
  let failedWorkers = 0;
  let skippedWorkers = 0;

  try {
    // Load all campaign nodes and edges for cycle detection
    logger.info(`Loading campaign structure`, {
      campaignId: campaign.id,
      timestamp: campaignStartTime
    });

    const nodes = await prisma.campaignNodes.findMany({
      where: { campaign_id: campaign.id }
    });
    
    const edges = await prisma.campaignNodesEdges.findMany({
      where: { campaign_id: campaign.id }
    });

    logger.info(`Campaign structure loaded`, {
      campaignId: campaign.id,
      nodeCount: nodes.length,
      edgeCount: edges.length
    });
    
    // Check for cycles in the campaign graph
    const hasCycles = detectCycle(nodes, edges);
    if (hasCycles) {
      logger.error(`Campaign has cycles in its flow`, {
        campaignId: campaign.id,
        nodeCount: nodes.length,
        edgeCount: edges.length,
        timestamp: new Date()
      });
      return;
    }
    
    // Get pending workers to process
    const pendingWorkers = await prisma.campaignWorker.findMany({
      where: {
        campaign_id: campaign.id,
        execution_status: 'pending',
        execution_time: { lte: new Date() },
      },
      orderBy: { execution_time: 'asc' },
    });
    
    logger.info(`Found pending workers`, {
      campaignId: campaign.id,
      workerCount: pendingWorkers.length,
      timestamp: new Date()
    });
    
    // Process workers in parallel with a concurrency limit
    const workerChunks = [];
    for (let i = 0; i < pendingWorkers.length; i += config.batch.concurrency) {
      workerChunks.push(pendingWorkers.slice(i, i + config.batch.concurrency));
    }

    for (const chunk of workerChunks) {
      const chunkStartTime = new Date();
      await Promise.all(
        chunk.map(async (pendingWorker) => {
          const workerStartTime = new Date();
          try {
            const worker: WorkerData = {
              ...pendingWorker,
              execution_status: pendingWorker.execution_status as WorkerData['execution_status']
            };

            logger.info(`Processing worker`, {
              workerId: worker.id,
              campaignId: campaign.id,
              nodeId: worker.execution_node,
              leadId: worker.lead_id,
              startTime: workerStartTime
            });

            const node = await prisma.campaignNodes.findUnique({
              where: { id: String(worker.execution_node) }
            });

            if (!node) {
              logger.error(`Node not found for worker`, {
                workerId: worker.id,
                nodeId: worker.execution_node,
                campaignId: campaign.id
              });
              failedWorkers++;
              return;
            }

            const typedNode: NodeData = {
              ...node,
              node_type: node.node_type as NodeData['node_type']
            };

            // Check action limits
            const allowed = await checkActionLimit(worker.campaign_identity_id, typedNode.type);
            if (!allowed) {
              logger.info(`Worker skipped due to action limit`, {
                workerId: worker.id,
                nodeType: typedNode.type,
                campaignIdentityId: worker.campaign_identity_id
              });
              skippedWorkers++;
              return;
            }

            // Process based on node type
            if (typedNode.node_type === 'condition') {
              await handleConditionNode(worker, typedNode, campaign);
            } else {
              await handleActionNode(worker, typedNode, campaign);
            }

            totalWorkersProcessed++;

            logger.info(`Worker processed successfully`, {
              workerId: worker.id,
              nodeType: typedNode.type,
              duration: new Date().getTime() - workerStartTime.getTime()
            });

          } catch (error) {
            failedWorkers++;
            logger.error(`Error processing worker`, {
              workerId: pendingWorker.id,
              campaignId: campaign.id,
              error: (error as Error).message,
              stack: (error as Error).stack,
              duration: new Date().getTime() - workerStartTime.getTime()
            });
          }
        })
      );

      logger.info(`Worker chunk processed`, {
        campaignId: campaign.id,
        chunkSize: chunk.length,
        duration: new Date().getTime() - chunkStartTime.getTime()
      });
    }

    const campaignEndTime = new Date();
    logger.info(`Campaign processing completed`, {
      campaignId: campaign.id,
      totalDuration: campaignEndTime.getTime() - campaignStartTime.getTime(),
      totalWorkersProcessed,
      failedWorkers,
      skippedWorkers,
      startTime: campaignStartTime,
      endTime: campaignEndTime
    });

  } catch (error) {
    logger.error(`Critical error in campaign processing`, {
      campaignId: campaign.id,
      error: (error as Error).message,
      stack: (error as Error).stack,
      timestamp: new Date()
    });
    throw error;
  }
}

/**
 * Check if an action is allowed based on daily limits
 */
async function checkActionLimit(identityId: string, actionType: string): Promise<boolean> {
  // Use transaction to prevent race conditions
  return await prisma.$transaction(async (tx) => {
    const limitRow = await tx.action_limits.findUnique({
      where: {
        identity_id_key: {
          identity_id: identityId,
          key: actionType,
        },
      },
    });

    // Get limit value or use default
    let limit = limitRow?.value ?? config.limits.defaultActionValue;
    
    const today = getStartOfDay();
    const tomorrow = getStartOfTomorrow();

    // Count actions used today
    const used = await tx.campaignWorker.count({
      where: {
        campaign_identity_id: identityId,
        type: actionType,
        OR: [
          { executed_at: { gte: today } },
          {
            execution_status: 'pending',
            execution_time: { gte: today, lt: tomorrow }
          }
        ]
      },
    });

    return used < limit;
  });
}

/**
 * Handle execution of a condition node
 */
async function handleConditionNode(
  worker: WorkerData, 
  node: NodeData, 
  campaign: CampaignData
): Promise<void> {
  try {
    logger.info(`Handling condition node ${node.id} for worker ${worker.id}`);
    
    // Get previous execution result
    let prevExecution = null;
    if (worker.previous_worker_id) {
      prevExecution = await prisma.campaignWorker.findFirst({
        where: {
          id: worker.previous_worker_id,
          lead_id: worker.lead_id,
          campaign_id: worker.campaign_id,
          execution_status: 'completed'
        },
        orderBy: { execution_time: 'desc' },
      });
    }

    let nodeResult = null;
    let prevResultObject: Record<string, any> = {};
    let currentEdgeCondition;

    if (prevExecution) {
      prevResultObject = safeJsonParse(prevExecution.execution_result) || {};
      nodeResult = prevResultObject.result;
      
      // If no result is available, evaluate the condition
      if (!nodeResult) {
        nodeResult = await evaluateCondition(
          prevExecution.type, 
          prevResultObject, 
          worker, 
          campaign
        );
        
        // Update the previous execution with the result
        if (nodeResult) {
          await prisma.campaignWorker.update({
            where: { id: prevExecution.id },
            data: {
              execution_result: JSON.stringify({ result: nodeResult })
            },
          });
        }
      }

      // Find which edge condition matches our result
      currentEdgeCondition = await prisma.campaignNodesEdges.findFirst({
        where: { 
          target_node_id: node.id, 
          condition: nodeResult 
        },
      });
    }

    // If we found a matching edge, mark the worker as completed and enqueue next nodes
    if (currentEdgeCondition) {
      await markWorkerAsCompleted(worker.id, '', null);

      // Get next edges from this node
      const nextEdges = await prisma.campaignNodesEdges.findMany({
        where: { source_node_id: node.id },
      });

      // For each next edge, enqueue a new worker
      for (const edge of nextEdges) {
        const targetNode = await prisma.campaignNodes.findUnique({ 
          where: { id: edge.target_node_id } 
        });
        
        if (targetNode) {
          await enqueueWorker(worker, edge.target_node_id, edge.wait_time ?? 0);
        }
      }
    } else {
      // No matching condition found, mark as failed
      await markWorkerAsFailed(worker.id, '', null);
    }
  } catch (error) {
    logger.error(
      `Error handling condition node ${node.id} for worker ${worker.id}: ` +
      `${(error as Error).message}`
    );
    throw error;
  }
}

/**
 * Handle execution of an action node
 */
async function handleActionNode(
  worker: WorkerData, 
  node: NodeData, 
  campaign: CampaignData
): Promise<void> {
  try {
    logger.info(`Handling action node ${node.id} for worker ${worker.id}`);
    
    // Run the action
    const outcome = await runNodeAction(node, worker, campaign);

    // Mark the worker as completed with the result
    await markWorkerAsCompleted(worker.id, outcome.result, outcome.meta);

    // Get next edges
    const nextEdges = await prisma.campaignNodesEdges.findMany({
      where: { source_node_id: node.id },
    });

    // For each next edge, enqueue a new worker
    for (const edge of nextEdges) {
      const targetNode = await prisma.campaignNodes.findUnique({ 
        where: { id: edge.target_node_id } 
      });
      
      if (targetNode) {
        await enqueueWorker(worker, edge.target_node_id, edge.wait_time ?? 0);
      }
    }
  } catch (error) {
    logger.error(
      `Error handling action node ${node.id} for worker ${worker.id}: ` +
      `${(error as Error).message}`
    );
    throw error;
  }
}

/**
 * Get the flow trail of a lead through a campaign
 */
export async function getFlowTrail(campaignId: string, leadId: string): Promise<any[]> {
  try {
    logger.info(`Getting flow trail for campaign ${campaignId}, lead ${leadId}`);
    
    // Get all completed workers for this campaign and lead
    const workers = await prisma.campaignWorker.findMany({
      where: {
        campaign_id: campaignId,
        lead_id: leadId,
        execution_status: 'completed'
      },
      orderBy: {
        executed_at: 'asc',
      }
    });

    // Map workers to flow trail items
    const flow = await Promise.all(
      workers.map(async (worker) => {
        const node = await prisma.campaignNodes.findUnique({
          where: { id: String(worker.execution_node) },
        });

        return {
          nodeId: worker.execution_node,
          label: node?.label,
          type: worker.type,
          executed_at: worker.executed_at,
          result: worker.execution_cretirea,
          nodeType: node?.type
        };
      })
    );

    logger.info(`Found ${flow.length} flow trail items for campaign ${campaignId}, lead ${leadId}`);
    return flow;
  } catch (error) {
    logger.error(
      `Error getting flow trail for campaign ${campaignId}, lead ${leadId}: ` +
      `${(error as Error).message}`
    );
    return [];
  }
}

/**
 * Detect if a worker is stuck in a loop
 */
async function detectWorkerLoop(worker: WorkerData): Promise<{ isLoop: boolean; path: string[] }> {
  const maxLoopSize = 20; // Adjust based on your largest expected legitimate workflow
  const path: string[] = [worker.execution_node];
  let currentWorkerId = worker.previous_worker_id;
  let currentWorker: any = null;
  const visitedNodes = new Set<string>();
  
  // Start with the current worker's previous worker and traverse backward
  while (currentWorkerId && path.length < maxLoopSize) {
    currentWorker = await prisma.campaignWorker.findUnique({
      where: { id: currentWorkerId }
    });
    
    if (!currentWorker) break;
    
    const nodeId = currentWorker.execution_node;
    path.unshift(nodeId);
    
    // If we've seen this node before, it's a loop
    if (visitedNodes.has(nodeId)) {
      return { isLoop: true, path };
    }
    
    visitedNodes.add(nodeId);
    currentWorkerId = currentWorker.previous_worker_id;
  }
  
  return { isLoop: false, path };
} 