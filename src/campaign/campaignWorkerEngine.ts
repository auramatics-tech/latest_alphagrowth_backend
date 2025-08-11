import { PrismaClient } from '@prisma/client';
import axios from 'axios';
import { CAMPAIGN_FLOW_ACTONS, CONNECTION_REQUEST_TYPE } from '../config/constants';
import IdentityService from "../services/identities.services"
const prisma = new PrismaClient();

interface Outcome {
  result: any;
  meta: Record<string, any>;
}

const BATCH_SIZE = 100;
const MAX_WORKERS_PER_BATCH = 3; // Maximum workers to create per batch to avoid suspicious activity
const MIN_DELAY_MINUTES = 5; // Minimum delay between workers
const MAX_DELAY_MINUTES = 30; // Maximum delay between workers

// Testing mode - set NODE_ENV=test or IMMEDIATE_EXECUTION=true to skip delays
const IMMEDIATE_EXECUTION = process.env.NODE_ENV === 'test' || process.env.IMMEDIATE_EXECUTION === 'true';

// Global batch storage for relation check requests by identity
const relationCheckBatches = new Map<string, {
  requests: Array<{
    worker: any;
    leadProfileUrl: string;
    campaignUser: string;
  }>;
  timeoutId?: NodeJS.Timeout;
}>();

// Batch timeout duration (milliseconds) - collect requests for 5 seconds before sending
const BATCH_TIMEOUT_MS = 5000;

export async function runAllCampaignWorkers(): Promise<void> {
  console.log('🚀 Starting runAllCampaignWorkers...');
  let offset = 0;
  let hasMore = true;
  let totalCampaignsProcessed = 0;

  while (hasMore) {
    console.log(`📋 Fetching campaigns with offset: ${offset}, limit: ${BATCH_SIZE}`);

    const activeCampaigns = await prisma.campaign.findMany({
      where: {
        status: 'active',
      },
      skip: offset,
      take: BATCH_SIZE,
    });

    hasMore = activeCampaigns.length === BATCH_SIZE;
    offset += BATCH_SIZE;
    totalCampaignsProcessed += activeCampaigns.length;

    console.log(`📊 Found ${activeCampaigns.length} active campaigns (Total processed: ${totalCampaignsProcessed})`);

    for (const campaign of activeCampaigns) {
      console.log(`\n🎯 Processing campaign: ${campaign.id} - "${campaign.name || 'Unnamed'}"`);
      const startTime = Date.now();

      try {
        await ensureCampaignStarted(campaign.id);
        await runCampaignWorker(campaign);

        const duration = Date.now() - startTime;
        console.log(`✅ Campaign ${campaign.id} processed successfully in ${duration}ms`);
      } catch (err) {
        const duration = Date.now() - startTime;
        console.error(`❌ Error processing campaign ${campaign.id} after ${duration}ms:`, err);
      }
    }
  }

  console.log(`🏁 Finished runAllCampaignWorkers. Total campaigns processed: ${totalCampaignsProcessed}`);
}

async function ensureCampaignStarted(campaignId: string): Promise<void> {
  console.log(`🔍 Ensuring campaign ${campaignId} is started...`);

  const nodes = await prisma.campaignNodes.findMany({ where: { campaign_id: campaignId } });
  const edges = await prisma.campaignNodesEdges.findMany({ where: { campaign_id: campaignId } });
  console.log(`📐 Campaign structure - Nodes: ${nodes.length}, Edges: ${edges.length}`);

  const incoming = new Set(edges.map(e => e.target_node_id));
  const startNode = nodes.find(n => !incoming.has(n.id));
  console.log(`🎬 Start node: ${startNode?.id} (${startNode?.label || 'No label'})`);

  if (!startNode) {
    console.log(`⚠️  No start node found for campaign ${campaignId}, skipping`);
    return;
  }

  // 🔍 Find the first non-condition next node
  const outgoingEdges = edges.filter(e => e.source_node_id === startNode.id);
  const nextNode = outgoingEdges
    .map(e => nodes.find(n => n.id === e.target_node_id))
    .find(n => n && n.node_type !== 'condition');
  console.log(`➡️  Next node: ${nextNode?.id} (${nextNode?.label || 'No label'})`);

  const actionType: any = nextNode?.action_key || startNode?.action_key;
  console.log(`🎭 Action type determined: ${actionType}`);

  const campaignIdentities = await prisma.campaignIdentities.findMany({
    where: { campaign_id: campaignId },
  });
  console.log(`👥 Found ${campaignIdentities.length} campaign identities`);

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);

  let totalWorkersCreated = 0;

  for (let i = 0; i < campaignIdentities.length; i++) {
    const identity = campaignIdentities[i];
    console.log(`\n👤 Processing identity ${i + 1}/${campaignIdentities.length}: ${identity.identity_id}`);

    // Check remaining capacity for this action type BEFORE creating workers
    const remainingCapacity = await getRemainingActionCapacity(identity.identity_id, actionType);
    console.log(`📊 Remaining action capacity for ${actionType}: ${remainingCapacity}`);

    if (remainingCapacity <= 0) {
      console.log(`🚫 No remaining capacity for ${actionType}, skipping worker creation for identity ${identity.identity_id}`);
      continue;
    }

    // Limit workers to both batch size AND remaining action capacity
    const maxleadsPerBatch = remainingCapacity;
    console.log(`🎛️ capacity: ${remainingCapacity})`);

    const startedLeadIds = await prisma.campaignWorker.findMany({
      where: {
        campaign_id: campaignId,
        campaign_identity_id: identity.identity_id,
      },
      select: { lead_id: true },
    });

    const startedIds = startedLeadIds.map(w => w.lead_id);
    console.log(`🚫 Excluding ${startedIds.length} leads already started`);

    // need to change this to fetch leads from campagin leads table
    const leads = await prisma.leads.findMany({
      where: {
        id: {
          notIn: startedIds,
        },
      },
      take: maxleadsPerBatch,
    });
    console.log(`👥 Found ${leads.length} available leads for processing`);

    if (leads.length === 0) {
      console.log(`⚠️  No available leads for identity ${identity.identity_id}`);
      continue;
    }

    for (let i = 0; i < leads.length; i++) {
      const lead = leads[i];

      // Calculate execution time based on existing workers and limits
      let executionTime = new Date();

      if (IMMEDIATE_EXECUTION) {
        // For testing - execute immediately
        console.log(`🧪 Testing mode: Scheduling worker ${i + 1}/${leads.length} for immediate execution`);
      } else {
        // Production mode - intelligent scheduling based on existing workers

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        // Get current usage for today for this identity and action type
        const todayUsage = await prisma.campaignWorker.count({
          where: {
            campaign_identity_id: identity.identity_id,
            type: actionType,
            OR: [
              { executed_at: { gte: today, lt: tomorrow } },
              {
                execution_status: { in: ['pending', 'processing'] },
                execution_time: { gte: today, lt: tomorrow }
              }
            ]
          },
        });

        const limitRow = await prisma.action_limits.findUnique({
          where: {
            identity_id_key: {
              identity_id: identity.identity_id,
              key: actionType,
            },
          },
        });

        const dailyLimit = limitRow?.value ?? 0;
        const remainingToday = Math.max(0, dailyLimit - todayUsage);

        console.log(`📊 Daily scheduling - Limit: ${dailyLimit}, Used today: ${todayUsage}, Remaining: ${remainingToday}`);

        if (remainingToday > i) {
          // Can schedule for today
        } else {
          // Daily limit reached - schedule for next day
          console.log(`📅 Daily limit reached for ${actionType}. Scheduling for next day.`);

          executionTime = new Date();

          // Set a reasonable start time for next day (9 AM with some variation)
          const startHour = 9;
          const hourVariation = Math.floor(Math.random() * 8); // 0-7 hours
          const minuteVariation = Math.floor(Math.random() * 60); // 0-59 minutes

          executionTime.setHours(startHour + hourVariation, minuteVariation, 0, 0);

          // Add progressive delay for multiple workers scheduled for next day
          const progressiveDelayMinutes = i * 30; // 30 minutes between each worker
          executionTime.setMinutes(executionTime.getMinutes() + progressiveDelayMinutes);

          console.log(`📅 Next day scheduling: ${executionTime.toISOString()} (starts at ${startHour + hourVariation}:${String(minuteVariation).padStart(2, '0')} +${progressiveDelayMinutes}min)`);
        }
      }

      await prisma.campaignWorker.create({
        data: {
          campaign_id: campaignId,
          campaign_identity_id: identity.identity_id,
          lead_id: lead.id,
          execution_node: String(nextNode?.id || startNode.id),
          type: actionType,
          execution_cretirea: null,
          execution_time: executionTime,
          execution_status: 'pending',
        },
      });
      console.log("create----------------", 1);

      totalWorkersCreated++;
    }

    console.log(`✅ Created ${leads.length} workers for identity ${identity.identity_id} (within action limits)`);
  }

  console.log(`🎉 Campaign ${campaignId} initialization complete. Total workers created: ${totalWorkersCreated}`);
}

export async function runCampaignWorker(campaign: any): Promise<void> {
  console.log(`\n🏃 Running campaign worker for campaign: ${campaign.id}`);
  console.log(`🧪 Execution mode: ${IMMEDIATE_EXECUTION ? 'TESTING (immediate)' : 'PRODUCTION (staggered)'}`);

  // Step 1: Process completed workers that need their next nodes added
  console.log(`\n🔄 Checking for completed workers needing next node processing...`);

  const completedWorkersNeedingNextNodes = await prisma.campaignWorker.findMany({
    where: {
      campaign_id: campaign.id,
      execution_status: 'completed',
      next_node_added: 'pending',
    },
    orderBy: { executed_at: 'asc' },
  });

  console.log(`📋 Found ${completedWorkersNeedingNextNodes.length} completed workers needing next node processing`);

  if (completedWorkersNeedingNextNodes.length > 0) {
    // Separate addRelation workers from others
    const addRelationWorkers = completedWorkersNeedingNextNodes.filter(w => w.type === 'action_invitation' || w.type === CAMPAIGN_FLOW_ACTONS.action_invitation);
    const otherWorkers = completedWorkersNeedingNextNodes.filter(w => w.type !== 'action_invitation' && w.type !== CAMPAIGN_FLOW_ACTONS.action_invitation);

    console.log(`📊 Worker breakdown: ${addRelationWorkers.length} addRelation, ${otherWorkers.length} others`);

    // Process addRelation workers - they need relation checking first
    if (addRelationWorkers.length > 0) {
      console.log(`\n🔗 Processing ${addRelationWorkers.length} addRelation workers (need relation checking)...`);

      for (const worker of addRelationWorkers) {
        try {
          const leadDetails = await prisma.leads.findUnique({
            where: { id: worker.lead_id }
          });

          if (leadDetails?.profile_url) {
            console.log(`📋 Adding addRelation worker ${worker.id} to relation check batch`);
            addToRelationCheckBatch(worker, leadDetails.profile_url, campaign.id);

            // Mark as relation check pending
            await prisma.campaignWorker.update({
              where: { id: worker.id },
              data: { next_node_added: 'relation_check_pending' }
            });
          } else {
            console.log(`⚠️  No profile URL for addRelation worker ${worker.id}, marking as failed`);
            await prisma.campaignWorker.update({
              where: { id: worker.id },
              data: {
                next_node_added: 'failed',
                execution_cretirea: 'inviteNotAccepted' // Default to not accepted
              }
            });
          }
        } catch (error) {
          console.error(`❌ Error processing addRelation worker ${worker.id}:`, error);
          await prisma.campaignWorker.update({
            where: { id: worker.id },
            data: { next_node_added: 'failed' }
          });
        }
      }
    }

    // Step 1.5: Process addRelation workers that have completed relation checking
    console.log(`\n🔗 Checking for addRelation workers with completed relation checks...`);

    const addRelationWorkersWithResults = await prisma.campaignWorker.findMany({
      where: {
        campaign_id: campaign.id,
        type: 'action_invitation',
        execution_status: 'completed',
        next_node_added: 'pending', // Now has actual result from relation check
        execution_cretirea: { not: null } // Has a result
      },
      orderBy: { executed_at: 'asc' },
    });

    console.log(`📋 Found ${addRelationWorkersWithResults.length} addRelation workers with relation check results`);

    if (addRelationWorkersWithResults.length > 0) {
      console.log(`🔍 DEBUG: addRelation workers details:`);
      addRelationWorkersWithResults.forEach((worker, index) => {
        console.log(`  ${index + 1}. Worker ${worker.id}: type=${worker.type}, status=${worker.execution_status}, result=${worker.execution_cretirea}, next_node_added=${worker.next_node_added}`);
        console.log(`     Lead: ${worker.lead_id}, Node: ${worker.execution_node}, Executed: ${worker.executed_at}`);
      });

      for (const worker of addRelationWorkersWithResults) {
        try {
          console.log(`\n🎯 Processing next nodes for addRelation worker: ${worker.id} with result: ${worker.execution_cretirea}`);

          // Before calling enqueueNextWorkersFromResult, let's validate the worker state
          console.log(`📋 DEBUG: Worker details before processing:`);
          console.log(`  - ID: ${worker.id}`);
          console.log(`  - Campaign: ${worker.campaign_id}`);
          console.log(`  - Lead: ${worker.lead_id}`);
          console.log(`  - Node: ${worker.execution_node}`);
          console.log(`  - Type: ${worker.type}`);
          console.log(`  - Status: ${worker.execution_status}`);
          console.log(`  - Result: ${worker.execution_cretirea}`);
          console.log(`  - Next node added: ${worker.next_node_added}`);

          await enqueueNextWorkersFromResult(worker);

          // Mark as processed
          await prisma.campaignWorker.update({
            where: { id: worker.id },
            data: { next_node_added: 'added' }
          });

          console.log(`✅ Next nodes processed for addRelation worker ${worker.id} - marked as 'added'`);
        } catch (error) {
          console.error(`❌ Error processing next nodes for addRelation worker ${worker.id}:`, error);

          // Mark as failed to avoid reprocessing
          await prisma.campaignWorker.update({
            where: { id: worker.id },
            data: { next_node_added: 'failed' }
          });
        }
      }
    }

    // Process other workers normally (they have immediate results)
    if (otherWorkers.length > 0) {
      console.log(`\n⚡ Processing ${otherWorkers.length} workers with immediate results...`);

      for (const worker of otherWorkers) {
        try {
          console.log(`\n⏭️  Processing next nodes for completed worker: ${worker.id} (type: ${worker.type}, result: ${worker.execution_cretirea})`);
          await enqueueNextWorkersFromResult(worker);

          // Mark as processed
          await prisma.campaignWorker.update({
            where: { id: worker.id },
            data: { next_node_added: 'added' }
          });

          console.log(`✅ Next nodes processed for worker ${worker.id}`);
        } catch (error) {
          console.error(`❌ Error processing next nodes for worker ${worker.id}:`, error);

          // Mark as failed to avoid reprocessing
          await prisma.campaignWorker.update({
            where: { id: worker.id },
            data: { next_node_added: 'failed' }
          });
        }
      }
    }
  }

  // Step 2: Process regular pending workers (existing logic)
  // First, let's see all workers for this campaign regardless of execution time
  const allWorkers = await prisma.campaignWorker.findMany({
    where: {
      campaign_id: campaign.id,
      execution_status: 'pending',
    },
    orderBy: { execution_time: 'asc' },
  });

  console.log(`📊 Total pending workers for campaign: ${allWorkers.length}`);

  if (allWorkers.length > 0) {
    const now = new Date();
    console.log(`🕐 Current time: ${now.toISOString()}`);
    console.log(`📅 Upcoming worker execution times:`);

    allWorkers.slice(0, 5).forEach((worker, index) => {
      const timeUntil = new Date(worker.execution_time).getTime() - now.getTime();
      const minutesUntil = Math.round(timeUntil / (1000 * 60));
      console.log(`  ${index + 1}. Worker ${worker.id}: ${worker.execution_time.toISOString()} (${minutesUntil > 0 ? `in ${minutesUntil} minutes` : `${Math.abs(minutesUntil)} minutes ago`})`);
    });

    if (allWorkers.length > 5) {
      console.log(`  ... and ${allWorkers.length - 5} more workers`);
    }
  }

  const pendingWorkers = await prisma.campaignWorker.findMany({
    where: {
      campaign_id: campaign.id,
      execution_status: 'pending',
      execution_time: { lte: new Date() },
    },
    orderBy: { execution_time: 'asc' },
  });

  console.log(`📋 Found ${pendingWorkers.length} pending workers ready for execution`);

  if (pendingWorkers.length === 0) {
    if (allWorkers.length > 0) {
      const nextExecution = allWorkers[0].execution_time;
      const timeUntil = new Date(nextExecution).getTime() - new Date().getTime();
      const minutesUntil = Math.round(timeUntil / (1000 * 60));
      console.log(`⏳ Next worker execution in ${minutesUntil} minutes at ${nextExecution.toISOString()}`);
      console.log(`💡 Tip: Set IMMEDIATE_EXECUTION=true environment variable for testing`);
    } else {
      console.log(`ℹ️  No workers exist for this campaign yet`);
    }
    console.log(`✅ No pending workers to process for campaign ${campaign.id}`);
    return;
  }

  // Group workers by identity for batch processing
  const workersByIdentity = new Map<string, any[]>();

  for (const worker of pendingWorkers) {
    const identityId = worker.campaign_identity_id;
    if (!workersByIdentity.has(identityId)) {
      workersByIdentity.set(identityId, []);
    }
    workersByIdentity.get(identityId)!.push(worker);
  }

  console.log(`🎯 Grouped workers into ${workersByIdentity.size} identity batches:`);
  for (const [identityId, workers] of workersByIdentity) {
    console.log(`  - Identity ${identityId}: ${workers.length} workers`);
  }

  // Process each identity's workers in batch
  let processedBatches = 0;
  for (const [identityId, workers] of workersByIdentity) {
    processedBatches++;
    console.log(`\n🔄 Processing batch ${processedBatches}/${workersByIdentity.size} for identity: ${identityId}`);

    try {
      await processBatchForIdentity(identityId, workers, campaign);
      console.log(`✅ Successfully processed batch for identity ${identityId}`);
    } catch (error) {
      console.error(`❌ Error processing batch for identity ${identityId}:`, error);
    }
  }

  console.log(`🏁 Completed processing all ${processedBatches} batches for campaign ${campaign.id}`);
}

async function processBatchForIdentity(identityId: string, workers: any[], campaign: any): Promise<void> {
  console.log(`\n🔍 Processing batch for identity ${identityId} with ${workers.length} workers`);

  const identity = await prisma.campaignIdentities.findFirst({
    where: { identity_id: identityId },
  });

  if (!identity) {
    console.log(`❌ Identity ${identityId} not found in database, skipping batch`);
    return;
  }

  console.log(`👤 Identity found: ${identity.identity_id} (DB ID: ${identity.id})`);

  // Separate condition nodes from action nodes
  const conditionWorkers: any[] = [];
  const actionWorkers: any[] = [];
  let skippedWorkers = 0;

  console.log(`🔄 Analyzing ${workers.length} workers...`);

  for (const worker of workers) {
    const node = await prisma.campaignNodes.findUnique({ where: { id: String(worker.execution_node) } });
    if (!node) {
      console.log(`⚠️  Node ${worker.execution_node} not found for worker ${worker.id}, skipping`);
      await markWorkerAsFailed(worker.id, 'node_not_found', { reason: 'Campaign node not found' });
      skippedWorkers++;
      continue;
    }

    // if (node.node_type === 'condition') {
    //   conditionWorkers.push({ worker, node });
    //   console.log(`🔀 Added condition worker: ${worker.id} (${node.type})`);
    // } else {
    actionWorkers.push({ worker, node });
    console.log(`⚡ Added action worker: ${worker.id} (${node.node_type})`);
    // }
  }

  console.log(`📊 Worker classification complete:`);
  console.log(`  - Condition workers: ${conditionWorkers.length}`);
  console.log(`  - Action workers: ${actionWorkers.length}`);
  console.log(`  - Skipped workers: ${skippedWorkers}`);

  // Process condition nodes individually (they need previous execution context)
  // if (conditionWorkers.length > 0) {
  //   console.log(`\n🔀 Processing ${conditionWorkers.length} condition workers individually...`);
  //   for (let i = 0; i < conditionWorkers.length; i++) {
  //     const { worker, node } = conditionWorkers[i];
  //     console.log(`🔄 Processing condition worker ${i + 1}/${conditionWorkers.length}: ${worker.id}`);

  //     try {
  //       await handleConditionNode(worker, node, campaign);
  //       console.log(`✅ Condition worker ${worker.id} processed successfully`);
  //     } catch (error) {
  //       console.error(`❌ Error processing condition worker ${worker.id}:`, error);
  //     }
  //   }
  // }

  // Process action nodes in batch with action limit enforcement
  if (actionWorkers.length > 0) {
    console.log(`\n⚡ Processing ${actionWorkers.length} action workers in batch...`);
    try {
      await handleBatchActionNodes(actionWorkers, campaign, identityId);
      console.log(`✅ Action batch processed successfully`);
    } catch (error) {
      console.error(`❌ Error processing action batch:`, error);
    }
  }

  console.log(`🎉 Batch processing complete for identity ${identityId}`);
}

async function getRemainingActionCapacity(identityId: string, actionType: string): Promise<number> {
  console.log(`🔍 Getting remaining capacity for identity ${identityId}, action: ${actionType}`);

  const limitRow = await prisma.action_limits.findUnique({
    where: {
      identity_id_key: {
        identity_id: identityId,
        key: actionType,
      },
    },
  });

  let limitValue = limitRow?.value ?? 0;
  if (actionType == 'startNode') {
    limitValue = 1;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  // Count ALL workers for today (executed, completed, pending, processing)
  // This should match the scheduling logic to avoid inconsistencies
  const actionCount = await prisma.campaignWorker.count({
    where: {
      campaign_identity_id: identityId,
      type: actionType,
      OR: [
        // Already executed today
        { executed_at: { gte: today, lt: tomorrow } },
        // Completed workers scheduled for today
        {
          execution_status: 'completed',
          execution_time: { gte: today, lt: tomorrow }
        },
        // Pending/processing workers scheduled for today (this was missing!)
        {
          execution_status: { in: ['pending', 'processing'] },
          execution_time: { gte: today, lt: tomorrow }
        }
      ]
    },
  });

  const remaining = Math.max(0, limitValue - actionCount);
  console.log(`📊 Action capacity - Limit: ${limitValue}, Used today (all statuses): ${actionCount}, Remaining: ${remaining}`);
  // return 1;
  return remaining;
}

async function checkActionLimit(identityId: string, actionType: string): Promise<boolean> {
  const remaining = await getRemainingActionCapacity(identityId, actionType);
  const allowed = remaining > 0;
  console.log(`📊 Action limit check - Remaining: ${remaining}, Allowed: ${allowed ? '✅' : '❌'}`);
  return allowed;
}

async function handleConditionNode(worker: any, node: any, campaign: any): Promise<void> {
  let prevExecution;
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

  if (!prevExecution) {
    // No previous execution found, mark as failed
    await markWorkerAsFailed(worker.id, 'no_previous_execution', null);
    return;
  }

  // Parse previous execution result only once
  let nodeResult = null;
  let prevResult = null;

  try {
    prevResult = prevExecution.execution_result ? JSON.parse(prevExecution.execution_result) : null;
    // Check if the previous result already contains an evaluated condition result
    nodeResult = prevResult && prevResult.result ? prevResult.result : null;
  } catch (error) {
    console.error('Error parsing previous execution result:', error);
  }

  // Only evaluate condition if no result exists
  if (!nodeResult) {
    nodeResult = await evaluateCondition(prevExecution.type, prevResult || {}, worker, campaign);

    // Update the previous worker with the evaluated result to avoid re-evaluation
    if (nodeResult) {
      await prisma.campaignWorker.update({
        where: { id: prevExecution.id },
        data: {
          execution_result: JSON.stringify({ result: nodeResult })
        },
      });
    }
  }

  // Find matching edge condition
  const currentEdgeCondition = await prisma.campaignNodesEdges.findFirst({
    where: { target_node_id: node.id, condition: nodeResult },
  });

  if (currentEdgeCondition) {
    await markWorkerAsCompleted(worker.id, nodeResult, { condition: nodeResult });

    const nextEdges = await prisma.campaignNodesEdges.findMany({
      where: { source_node_id: node.id },
    });

    // Create a transaction to ensure all enqueuing happens atomically
    await prisma.$transaction(async (tx) => {
      for (const edge of nextEdges) {
        const targetNode = await tx.campaignNodes.findUnique({
          where: { id: edge.target_node_id }
        });

        if (targetNode) {
          await enqueueWorker(worker, edge.target_node_id, edge.wait_time ?? 0);
        }
      }
    });
  } else {
    await markWorkerAsFailed(worker.id, nodeResult, { condition: nodeResult });
  }
}

async function handleBatchActionNodes(actionWorkers: any[], campaign: any, identityId: string): Promise<void> {
  console.log(`\n🔄 Starting batch action processing for ${actionWorkers.length} workers`);

  // Group actions by type for better organization
  const actionsByType = new Map<string, any[]>();

  for (const { worker, node } of actionWorkers) {
    if (!actionsByType.has(node.action_key)) {
      actionsByType.set(node.action_key, []);
    }
    actionsByType.get(node.action_key)!.push({ worker, node });
  }
  console.log("actionsByType", actionsByType);

  console.log(`📊 Actions grouped by type:`);
  for (const [type, workers] of actionsByType) {
    console.log(`  - ${type}: ${workers.length} workers`);
  }

  // Prepare batch actions for LinkedIn API
  const linkedinActions: any[] = [];
  const emailActions: any[] = [];
  const skippedWorkers: any[] = [];
  let processedWorkers = 0;

  console.log(`🔄 Preparing actions for batch processing with action limit enforcement...`);

  for (const [actionType, workerNodes] of actionsByType) {
    console.log(`\n🎯 Processing ${actionType} actions (${workerNodes.length} workers)`);

    // Handle waitNode specially - immediately create next nodes with delay
    if (actionType === 'waitNode' || actionType === 'wait') {
      console.log(`⏰ Processing ${workerNodes.length} wait nodes - creating next nodes with delay`);

      for (const { worker, node } of workerNodes) {
        try {
          console.log(`🕐 Processing wait node for worker ${worker.id}`);

          // Mark wait node as completed immediately
          await markWorkerAsCompleted(worker.id, 'wait_completed', {
            wait_processed_at: new Date().toISOString()
          });

          // Get wait time from node configuration (in hours)
          const nodeDetails = await prisma.campaignNodes.findUnique({
            where: { id: node.id }
          });

          let waitTimeHours = 1; // Default 1 hour

          // Try to get wait time from different possible sources
          if (nodeDetails?.wait_node_time) {
            waitTimeHours = nodeDetails.wait_node_time;
          } else if (nodeDetails?.message) {
            try {
              const messageObj = typeof nodeDetails.message === 'string'
                ? JSON.parse(nodeDetails.message)
                : nodeDetails.message;
              if (messageObj && typeof messageObj === 'object' && 'waitTime' in messageObj) {
                waitTimeHours = Number(messageObj.waitTime) || 1;
              }
            } catch (parseError) {
              console.log(`⚠️  Could not parse message for wait time, using default: ${parseError}`);
            }
          }

          console.log(`⏱️  Wait time configured: ${waitTimeHours} hours`);

          // Find next edges and create workers with delayed execution
          const nextEdges = await prisma.campaignNodesEdges.findMany({
            where: { source_node_id: node.id },
          });

          console.log(`🔗 Found ${nextEdges.length} next edges from wait node`);

          for (const edge of nextEdges) {
            const targetNode = await prisma.campaignNodes.findUnique({
              where: { id: edge.target_node_id }
            });

            if (targetNode) {
              // Calculate execution time with wait delay
              const executionTime = new Date();
              // executionTime.setHours(executionTime.getHours() + waitTimeHours);

              console.log(`📅 Creating next worker for node ${targetNode.id} scheduled for: ${executionTime.toISOString()}`);

              // Create the next worker with delayed execution
              await prisma.campaignWorker.create({
                data: {
                  campaign_id: worker.campaign_id,
                  campaign_identity_id: worker.campaign_identity_id,
                  lead_id: worker.lead_id,
                  execution_node: String(edge.target_node_id),
                  previous_worker_id: String(worker.id),
                  type: targetNode.type,
                  execution_cretirea: null,
                  execution_time: executionTime,
                  execution_status: 'pending',
                  next_node_added: 'pending',
                },
              });


              console.log(`✅ Next worker created for wait node → ${targetNode.type} (${targetNode.label || targetNode.id})`);
            }
          }

          // Mark wait node as having next nodes added
          await prisma.campaignWorker.update({
            where: { id: worker.id },
            data: { next_node_added: 'added' }
          });

          console.log(`✅ Wait node ${worker.id} processed - next nodes scheduled with ${waitTimeHours}h delay`);

        } catch (error) {
          console.error(`❌ Error processing wait node ${worker.id}:`, error);
          await markWorkerAsFailed(worker.id, 'wait_failed', { error: (error as Error).message });
        }
      }

      continue; // Skip normal action processing for wait nodes
    }

    // Handle proEmail specially - check lead's pro_email and create next nodes immediately
    if (actionType === 'proEmail' || actionType === CAMPAIGN_FLOW_ACTONS.condition_has_email) {
      console.log(`📧 Processing ${workerNodes.length} proEmail checks - checking lead pro_email`);

      for (const { worker, node } of workerNodes) {
        try {
          console.log(`📋 Processing proEmail check for worker ${worker.id}, lead ${worker.lead_id}`);

          // Get lead details to check pro_email
          const leadDetails = await prisma.leads.findUnique({
            where: { id: worker.lead_id }
          });

          if (!leadDetails) {
            console.log(`❌ Lead ${worker.lead_id} not found`);
            await markWorkerAsFailed(worker.id, 'lead_not_found', { reason: 'Lead not found in database' });
            continue;
          }

          // Check if lead has pro_email
          const hasProEmail = leadDetails.pro_email && leadDetails.pro_email.trim() !== '';
          // const result = hasProEmail ? 'hasProEmail' : 'noProEmail';
          const result = hasProEmail ? CAMPAIGN_FLOW_ACTONS.condition_has_email : 'noProEmail';

          console.log(`📧 Lead ${worker.lead_id} pro_email check: ${result} (email: ${leadDetails.pro_email || 'none'})`);

          // Mark proEmail check as completed with result
          await markWorkerAsCompleted(worker.id, result, {
            pro_email: leadDetails.pro_email,
            checked_at: new Date().toISOString()
          });

          // Find next edges that match this result
          const nextEdges = await prisma.campaignNodesEdges.findMany({
            where: {
              source_node_id: node.id,
              OR: [
                { condition: result }, // Exact match
                { condition: null },   // No condition (fallback)
                { condition: '' }      // Empty condition (fallback)
              ]
            },
          });

          // Prioritize edges with exact condition match
          const exactMatchEdges = nextEdges.filter(edge => edge.condition === result);
          const fallbackEdges = nextEdges.filter(edge => !edge.condition || edge.condition.trim() === '' || edge.condition.trim() == "No");

          const edgesToProcess = exactMatchEdges.length > 0 ? exactMatchEdges : fallbackEdges;

          console.log(`🔗 Found ${edgesToProcess.length} matching edges for result "${result}"`);

          for (const edge of edgesToProcess) {
            const targetNode = await prisma.campaignNodes.findUnique({
              where: { id: edge.target_node_id }
            });

            if (targetNode) {
              // Calculate execution time with wait time from edge
              const executionTime = new Date();
              const waitTimeMinutes = edge.wait_time || 0;
              executionTime.setMinutes(executionTime.getMinutes() + waitTimeMinutes);


              console.log(`📅 Creating next worker for node ${targetNode.id} (${targetNode.type}) scheduled for: ${executionTime.toISOString()}`);

              // Create the next worker
              await prisma.campaignWorker.create({
                data: {
                  campaign_id: worker.campaign_id,
                  campaign_identity_id: worker.campaign_identity_id,
                  lead_id: worker.lead_id,
                  execution_node: String(edge.target_node_id),
                  previous_worker_id: String(worker.id),
                  type: targetNode.type,
                  execution_cretirea: null,
                  execution_time: executionTime,
                  execution_status: 'pending',
                  next_node_added: 'pending',
                },
              });
              console.log("create----------------", 3);

              console.log(`✅ Next worker created for proEmail → ${targetNode.type} (${targetNode.label || targetNode.id})`);
            }
          }

          // Mark proEmail check as having next nodes added
          await prisma.campaignWorker.update({
            where: { id: worker.id },
            data: { next_node_added: 'added' }
          });

          console.log(`✅ ProEmail check ${worker.id} processed - result: ${result}, next nodes created`);

        } catch (error) {
          console.error(`❌ Error processing proEmail check ${worker.id}:`, error);
          await markWorkerAsFailed(worker.id, 'proemail_failed', { error: (error as Error).message });
        }
      }

      continue; // Skip normal action processing for proEmail checks
    }

    if (actionType === 'proEmail' || actionType === CAMPAIGN_FLOW_ACTONS.condition_has_email) {
      console.log(`📧 Processing ${workerNodes.length} proEmail checks - checking lead pro_email`);

      for (const { worker, node } of workerNodes) {
        try {
          console.log(`📋 Processing proEmail check for worker ${worker.id}, lead ${worker.lead_id}`);

          // Get lead details to check pro_email
          const leadDetails = await prisma.leads.findUnique({
            where: { id: worker.lead_id }
          });

          if (!leadDetails) {
            console.log(`❌ Lead ${worker.lead_id} not found`);
            await markWorkerAsFailed(worker.id, 'lead_not_found', { reason: 'Lead not found in database' });
            continue;
          }

          // Check if lead has pro_email
          const hasProEmail = leadDetails.pro_email && leadDetails.pro_email.trim() !== '';
          // const result = hasProEmail ? 'hasProEmail' : 'noProEmail';
          const result = hasProEmail ? CAMPAIGN_FLOW_ACTONS.condition_has_email : 'noProEmail';

          console.log(`📧 Lead ${worker.lead_id} pro_email check: ${result} (email: ${leadDetails.pro_email || 'none'})`);

          // Mark proEmail check as completed with result
          await markWorkerAsCompleted(worker.id, result, {
            pro_email: leadDetails.pro_email,
            checked_at: new Date().toISOString()
          });

          // Find next edges that match this result
          const nextEdges = await prisma.campaignNodesEdges.findMany({
            where: {
              source_node_id: node.id,
              OR: [
                { condition: result }, // Exact match
                { condition: null },   // No condition (fallback)
                { condition: '' }      // Empty condition (fallback)
              ]
            },
          });

          // Prioritize edges with exact condition match
          const exactMatchEdges = nextEdges.filter(edge => edge.condition === result);
          const fallbackEdges = nextEdges.filter(edge => !edge.condition || edge.condition.trim() === '' || edge.condition.trim() == "No");

          const edgesToProcess = exactMatchEdges.length > 0 ? exactMatchEdges : fallbackEdges;

          console.log(`🔗 Found ${edgesToProcess.length} matching edges for result "${result}"`);

          for (const edge of edgesToProcess) {
            const targetNode = await prisma.campaignNodes.findUnique({
              where: { id: edge.target_node_id }
            });

            if (targetNode) {
              // Calculate execution time with wait time from edge
              const executionTime = new Date();
              const waitTimeMinutes = edge.wait_time || 0;
              executionTime.setMinutes(executionTime.getMinutes() + waitTimeMinutes);


              console.log(`📅 Creating next worker for node ${targetNode.id} (${targetNode.type}) scheduled for: ${executionTime.toISOString()}`);

              // Create the next worker
              await prisma.campaignWorker.create({
                data: {
                  campaign_id: worker.campaign_id,
                  campaign_identity_id: worker.campaign_identity_id,
                  lead_id: worker.lead_id,
                  execution_node: String(edge.target_node_id),
                  previous_worker_id: String(worker.id),
                  type: targetNode.type,
                  execution_cretirea: null,
                  execution_time: executionTime,
                  execution_status: 'pending',
                  next_node_added: 'pending',
                },
              });
              console.log("create----------------", 3);

              console.log(`✅ Next worker created for proEmail → ${targetNode.type} (${targetNode.label || targetNode.id})`);
            }
          }

          // Mark proEmail check as having next nodes added
          await prisma.campaignWorker.update({
            where: { id: worker.id },
            data: { next_node_added: 'added' }
          });

          console.log(`✅ ProEmail check ${worker.id} processed - result: ${result}, next nodes created`);

        } catch (error) {
          console.error(`❌ Error processing proEmail check ${worker.id}:`, error);
          await markWorkerAsFailed(worker.id, 'proemail_failed', { error: (error as Error).message });
        }
      }

      continue; // Skip normal action processing for proEmail checks
    }
    // Get remaining capacity for this action type
    const remainingCapacity = await getRemainingActionCapacity(identityId, actionType);
    console.log(`📊 Remaining capacity for ${actionType}: ${remainingCapacity}`);

    // if (remainingCapacity <= 0) {
    //   console.log(`🚫 No remaining capacity for ${actionType}, rescheduling all ${workerNodes.length} workers to next day`);
    //   // Reschedule all workers to next day instead of marking as failed
    //   for (const { worker } of workerNodes) {
    //     await rescheduleWorkerToNextDay(worker.id, 'action_limit_exceeded', {
    //       reason: `Daily limit exceeded for ${actionType}, rescheduled to next day`,
    //       actionType: actionType
    //     });
    //     skippedWorkers.push(worker);
    //   }
    //   continue;
    // }

    // Limit workers to remaining capacity
    const allowedWorkers = workerNodes.slice(0, 1);
    const exceededWorkers = workerNodes.slice(1);

    if (exceededWorkers.length > 0) {
      console.log(`⚠️  ${exceededWorkers.length} workers exceed action limit, will be rescheduled to next day`);
      // Reschedule exceeded workers to next day instead of marking as failed
      for (const { worker } of exceededWorkers) {
        await rescheduleWorkerToNextDay(worker.id, 'action_limit_exceeded', {
          reason: `Would exceed daily limit for ${actionType}, rescheduled to next day`,
          actionType: actionType
        });
        skippedWorkers.push(worker);
      }
    }

    console.log(`✅ Processing ${allowedWorkers.length}/${workerNodes.length} workers for ${actionType}`);

    for (const { worker, node } of allowedWorkers) {
      processedWorkers++;
      console.log(`📝 Processing worker ${processedWorkers}: ${worker.id}`);

      const leadDetails = await prisma.leads.findUnique({
        where: { id: worker.lead_id }
      });

      if (!leadDetails) {
        console.log(`⚠️  Lead ${worker.lead_id} not found, skipping worker ${worker.id}`);
        await markWorkerAsFailed(worker.id, 'lead_not_found', { reason: 'Lead not found in database' });
        skippedWorkers.push(worker);
        continue;
      }

      console.log(`👤 Lead found: ${leadDetails.id}`);

      if (actionType === 'visitProfile' || actionType === 'action_invitation' ||
        actionType === 'sendLinkedinMessage' || actionType === 'linkedinFollowLead'
        || [CAMPAIGN_FLOW_ACTONS.action_visit_profile, CAMPAIGN_FLOW_ACTONS.action_invitation,
        CAMPAIGN_FLOW_ACTONS.action_send_message
        ].includes(actionType)) {

        if (leadDetails.profile_url) {
          const action: any = {
            workerId: worker.id,
            type: actionType,
            leadId: worker.lead_id,
            profile_url: leadDetails.profile_url,
          };

          // Add message details for LinkedIn messages
          if (actionType === 'sendLinkedinMessage' || actionType == CAMPAIGN_FLOW_ACTONS.action_send_message) {


            const nodeDetails = await prisma.campaignNodes.findUnique({
              where: { id: node.id }
            });

            console.log("action---------", nodeDetails);
            action.messageDetails = nodeDetails?.message;
            console.log(`💬 Added message details for LinkedIn message`);
          }

          linkedinActions.push(action);
          console.log(`📌 Added to LinkedIn batch: ${actionType}`);
        } else {
          console.log(`⚠️  No profile URL for lead ${worker.lead_id}, skipping ${actionType}`);
          await markWorkerAsFailed(worker.id, 'no_profile_url', { reason: 'Profile URL not found' });
          skippedWorkers.push(worker);
        }
      } else if (actionType === 'sendEmail') {
        if (leadDetails.pro_email) {
          const nodeDetails = await prisma.campaignNodes.findUnique({
            where: { id: node.id }
          });

          emailActions.push({
            workerId: worker.id,
            type: actionType,
            leadId: worker.lead_id,
            email: leadDetails.pro_email,
            emailDetails: nodeDetails?.message,
            // Add lead details for template personalization
            ...leadDetails, // This will spread all lead properties
          });

          console.log(`📧 Added to email batch: ${leadDetails.pro_email}`);
        } else {
          console.log(`⚠️  No email for lead ${worker.lead_id}, skipping sendEmail`);
          await markWorkerAsFailed(worker.id, 'no_email', { reason: 'Professional email not found' });
          skippedWorkers.push(worker);
        }
      }
    }
  }

  console.log(`\n📋 Batch preparation complete:`);
  console.log(`  - LinkedIn actions: ${linkedinActions.length}`);
  console.log(`  - Email actions: ${emailActions.length}`);
  console.log(`  - Skipped/Failed workers: ${skippedWorkers.length}`);

  // Send batch LinkedIn actions
  if (linkedinActions.length > 0) {
    console.log(`\n🚀 Sending ${linkedinActions.length} LinkedIn actions to batch processor...`);
    await processBatchLinkedInActions(linkedinActions, identityId, campaign);
  }

  // Send batch email actions
  if (emailActions.length > 0) {
    console.log(`\n📧 Sending ${emailActions.length} email actions to batch processor...`);
    await processBatchEmailActions(emailActions, identityId, campaign);
  }

  if (linkedinActions.length === 0 && emailActions.length === 0) {
    console.log(`⚠️  No actions were prepared for batch processing`);
  }

  console.log(`✅ Batch action processing complete`);
}

async function processBatchLinkedInActions(actions: any[], identityId: string, campaign: any): Promise<void> {
  const startTime = Date.now();
  console.log(`\n🔗 Starting LinkedIn batch processing for identity ${identityId}`);
  console.log(`📊 Batch details: ${actions.length} actions`);
  console.log(`🎯 Action types: ${[...new Set(actions.map(a => a.type))].join(', ')}`);

  try {

    const identityDetail = await IdentityService.findIdentityById(identityId);
    console.log("identityDetail------------------", identityDetail);
    let linkdinConnection;
    if ((identityDetail?.connection_requests as any)?.length > 0) {
      linkdinConnection = identityDetail?.connection_requests.find((r) => r.type == CONNECTION_REQUEST_TYPE.linkedin)

    }

    if (!linkdinConnection?.id) {
      return;
    }

    const url = `${process.env.LINKEDIN_URL}/api/v1/linkedin-campaign-worker/linkedin-batch-actions/${linkdinConnection?.id}`;
    console.log(`🌐 Making API call to: ${url}`);

    // Prepare batch request payload
    const batchPayload = {
      actions: actions,
      callbackUrl: `${process.env.CALLBACK_BASE_URL || 'http://localhost:3000'}/pub/v1/campaigns/status-update`,
      campaignId: campaign.id
    };
    console.log("batchPayload----", batchPayload);


    // Fire and forget - don't wait for response
    axios.post(url, batchPayload).then((response) => {
      const duration = Date.now() - startTime;
      console.log(`📡 LinkedIn batch request sent successfully in ${duration}ms - Status: ${response.status}`);
    }).catch((err) => {
      const duration = Date.now() - startTime;
      console.error(`💥 LinkedIn batch error after ${duration}ms:`, err.message || err);
      // Mark all workers as failed on error
      actions.forEach(async (action) => {
        await markWorkerAsFailed(action.workerId, 'batch_error', { error: err.message });
      });
    });

    // Immediately mark workers as 'processing' to avoid duplicate processing
    for (const action of actions) {
      await prisma.campaignWorker.update({
        where: { id: action.workerId },
        data: {
          execution_status: 'processing', // New status to indicate work is in progress
          executed_at: new Date(),
        },
      });
      console.log(`🔄 Worker ${action.workerId} marked as processing`);
    }

    const duration = Date.now() - startTime;
    console.log(`🚀 LinkedIn batch request sent (fire-and-forget) in ${duration}ms`);
    console.log(`📡 Workers will be updated via callback when processing completes`);

  } catch (err: any) {
    const duration = Date.now() - startTime;
    console.error(`💥 LinkedIn batch setup error after ${duration}ms:`, err.message || err);

    // Mark all workers as failed on immediate error
    for (const action of actions) {
      await markWorkerAsFailed(action.workerId, 'batch_setup_error', { error: err.message });
    }
  }

  const totalDuration = Date.now() - startTime;
  console.log(`🏁 LinkedIn batch processing setup complete in ${totalDuration}ms`);
}

async function processBatchEmailActions(actions: any[], identityId: string, campaign: any): Promise<void> {
  const startTime = Date.now();
  console.log(`\n📧 Starting email batch processing for identity ${identityId}`);
  console.log(`📊 Batch details: ${actions.length} email actions`);

  try {
    // Get SMTP details for this identity
    console.log(`🔍 Fetching SMTP details for identity ${identityId}...`);
    const smtpDetails = await prisma.emailIdenties.findFirst({
      where: {
        identity_id: identityId,
        key: "smtp",
        status: true
      }
    });

    if (!smtpDetails) {
      console.log(`❌ SMTP details not found for identity ${identityId}`);
      for (const action of actions) {
        console.log(`❌ Marking worker ${action.workerId} as failed - no SMTP details`);
        await markWorkerAsFailed(action.workerId, 'email_failed', { reason: 'SMTP details not found' });
      }
      return;
    }

    console.log(`✅ SMTP details found for identity ${identityId}`);

    const url = `${process.env.WORKER_URL}email-campaign-worker`;
    console.log(`🌐 Making API call to: ${url}`);

    // Parse email settings from JSON string
    let emailSettings;
    try {
      emailSettings = typeof smtpDetails.value === 'string'
        ? JSON.parse(smtpDetails.value)
        : smtpDetails.value;
    } catch (parseError) {
      console.error(`❌ Error parsing SMTP details:`, parseError);
      for (const action of actions) {
        await markWorkerAsFailed(action.workerId, 'email_failed', { reason: 'Invalid SMTP configuration' });
      }
      return;
    }
    console.log(actions)
    // Prepare batch request with worker IDs and callback URL
    const batchRequest = {
      campaignId: campaign.id,
      emailSettings: emailSettings,
      recipients: actions.map(action => ({
        workerId: action.workerId,
        email: action.email,
        leadId: action.leadId,
        emailContent: action.emailDetails,
        // Add lead details for template personalization
        ...action, // This will spread all lead properties and action properties
      })),
      callbackUrl: `${process.env.CALLBACK_BASE_URL || 'http://localhost:3000'}/campaigns/status-update`,
    };

    console.log(batchRequest);

    console.log(`📧 Email batch request with ${batchRequest.recipients.length} recipients:`);
    batchRequest.recipients.forEach((recipient, index) => {
      console.log(`  ${index + 1}. ${recipient.email} (worker: ${recipient.workerId}, lead: ${recipient.leadId})`);
    });
    console.log(`📧 Email settings:`, {
      host: emailSettings?.host,
      port: emailSettings?.port,
      from: emailSettings?.from,
      subject: emailSettings?.subject
    });
    console.log(`📧 Full batch request structure:`, {
      campaignId: batchRequest.campaignId,
      recipientsCount: batchRequest.recipients.length,
      callbackUrl: batchRequest.callbackUrl,
      hasEmailSettings: !!batchRequest.emailSettings
    });

    // Fire and forget - don't wait for response
    axios.post(url, batchRequest).then((response) => {
      const duration = Date.now() - startTime;
      console.log(`📡 Email batch request sent successfully in ${duration}ms - Status: ${response.status}`);
      if (response.data.status !== 'accepted') {
        console.log(`⚠️  Email batch request not accepted: ${response.data.message || 'Unknown reason'}`);
        // Mark all workers as failed if batch was not accepted
        actions.forEach(async (action) => {
          await markWorkerAsFailed(action.workerId, 'email_batch_not_accepted', { reason: response.data.message || 'Email batch request rejected' });
        });
      }
    }).catch((err) => {
      const duration = Date.now() - startTime;
      console.error(`💥 Email batch error after ${duration}ms:`, err.message || err);
      // Mark all workers as failed on error
      actions.forEach(async (action) => {
        await markWorkerAsFailed(action.workerId, 'email_batch_error', { error: err.message });
      });
    });

    // Immediately mark workers as 'processing' to avoid duplicate processing
    for (const action of actions) {
      await prisma.campaignWorker.update({
        where: { id: action.workerId },
        data: {
          execution_status: 'processing', // New status to indicate work is in progress
          executed_at: new Date(),
        },
      });
      console.log(`🔄 Email worker ${action.workerId} marked as processing`);
    }

    const duration = Date.now() - startTime;
    console.log(`🚀 Email batch request sent (fire-and-forget) in ${duration}ms`);
    console.log(`📡 Email workers will be updated via callback when processing completes`);

  } catch (err: any) {
    const duration = Date.now() - startTime;
    console.error(`💥 Email batch setup error after ${duration}ms:`, err.message || err);

    // Mark all workers as failed on immediate error
    for (const action of actions) {
      await markWorkerAsFailed(action.workerId, 'email_setup_error', { error: err.message });
    }
  }

  const totalDuration = Date.now() - startTime;
  console.log(`🏁 Email batch processing setup complete in ${totalDuration}ms`);
}

async function markWorkerAsCompleted(workerId: string, result: string | null, meta: any | null): Promise<void> {
  console.log(`✅ Marking worker ${workerId} as completed with result: ${result}`);
  await prisma.campaignWorker.update({
    where: { id: workerId },
    data: {
      execution_status: 'completed',
      execution_cretirea: result,
      execution_result: (meta) ? JSON.stringify(meta || null) : null,
      executed_at: new Date(),
      next_node_added: 'pending', // Mark for next node processing
    },
  });
  console.log(`💾 Worker ${workerId} status updated to completed with next_node_added: 'pending'`);
}

async function markWorkerAsFailed(workerId: string, result: string | null, meta: any | null): Promise<void> {
  console.log(`❌ Marking worker ${workerId} as failed with result: ${result}`);
  await prisma.campaignWorker.update({
    where: { id: workerId },
    data: {
      execution_status: 'failed',
      execution_cretirea: result,
      execution_result: (meta) ? JSON.stringify(meta || null) : null,
      executed_at: new Date(),
      next_node_added: 'not_applicable', // No next nodes for failed workers
    },
  });
  console.log(`💾 Worker ${workerId} status updated to failed`);
}

async function rescheduleWorkerToNextDay(workerId: string, result: string | null, meta: any | null): Promise<void> {
  console.log(`🔄 Rescheduling worker ${workerId} to next day with result: ${result}`);

  // Calculate next day execution time (9 AM + random variation)
  const nextDay = new Date();
  nextDay.setDate(nextDay.getDate() + 1);
  nextDay.setHours(9, 0, 0, 0); // Set to 9 AM

  // Add random variation (0-120 minutes) to avoid all workers running at exactly the same time
  const randomMinutes = Math.floor(Math.random() * 120);
  nextDay.setMinutes(nextDay.getMinutes() + randomMinutes);

  await prisma.campaignWorker.update({
    where: { id: workerId },
    data: {
      execution_status: 'pending', // Keep as pending since it will be retried
      execution_cretirea: result,
      execution_result: (meta) ? JSON.stringify(meta || null) : null,
      execution_time: nextDay, // Reschedule to next day
    },
  });

  console.log(`📅 Worker ${workerId} rescheduled to: ${nextDay.toISOString()}`);
}

async function enqueueWorker(
  prevWorker: any,
  nextNodeId: string,
  waitTimeDays: number = 0
): Promise<void> {
  console.log(`⏭️  Enqueuing worker for node ${nextNodeId} (wait: ${waitTimeDays} ${IMMEDIATE_EXECUTION ? 'hours' : 'days'})`);

  const node = await prisma.campaignNodes.findUnique({ where: { id: nextNodeId } });
  if (!node) {
    console.log(`❌ Node ${nextNodeId} not found, cannot enqueue worker`);
    return;
  }

  console.log(`📝 Node found: ${node.label || node.id} (${node.type})`);

  // Check if a worker already exists for this node and previous worker
  const existingWorker = await prisma.campaignWorker.findFirst({
    where: {
      OR: [
        {
          lead_id: prevWorker.lead_id,
          execution_node: String(nextNodeId),
          execution_status: 'pending'
        },
        {
          previous_worker_id: String(prevWorker.id),
          execution_node: String(nextNodeId),
          execution_status: 'pending'
        }
      ]
    }
  });

  if (existingWorker) {
    console.log(`⚠️  Worker already exists for previous worker ${prevWorker.id} and node ${nextNodeId}, skipping`);
    return;
  }

  // Calculate execution time - use hours in test mode, days in production
  const executionTime = new Date();

  // if (IMMEDIATE_EXECUTION) {
  // Test mode: add hours instead of days for faster testing
  executionTime.setHours(executionTime.getHours());
  console.log(`🧪 Test mode: Creating worker scheduled for: ${executionTime.toISOString()} (+${waitTimeDays} hours)`);
  // } else {
  //   // Production mode: add days as usual
  //   executionTime.setDate(executionTime.getDate() + waitTimeDays);
  //   console.log(`⏰ Production mode: Creating worker scheduled for: ${executionTime.toISOString()} (+${waitTimeDays} days)`);
  // }

  await prisma.campaignWorker.create({
    data: {
      campaign_id: prevWorker.campaign_id,
      campaign_identity_id: prevWorker.campaign_identity_id,
      lead_id: prevWorker.lead_id,
      execution_node: String(nextNodeId),
      previous_worker_id: String(prevWorker.id),
      type: node.type,
      execution_cretirea: null,
      execution_time: executionTime,
      execution_status: 'pending',
    },
  });
  console.log("create----------------", 4);

  console.log(`✅ Worker enqueued successfully for node ${nextNodeId}`);
}

async function evaluateCondition(type: string, result: Record<string, any>, worker: any, campaign: any) {
  console.log('here')
  const leadProfileUrl = await leadDetails(worker.lead_id);
  console.log(type, 'type')
  switch (type) {
    case 'action_invitation':
      // Check if connection request is accepted or not
      if (leadProfileUrl?.profile_url) {
        // Add to batch for fire-and-forget relation check
        console.log(`🔄 Adding worker ${worker.id} to relation check batch for identity ${worker.campaign_identity_id}`);
        addToRelationCheckBatch(worker, leadProfileUrl?.profile_url, campaign.id);

        // Return immediate result based on previous worker execution result
        // Look for common previous worker that performed addRelation
        const addRelationWorker = await findCommonPreviousWorker(worker, 'action_invitation');
        if (addRelationWorker && addRelationWorker.execution_result) {
          try {
            const previousResult = JSON.parse(addRelationWorker.execution_result);
            if (previousResult.result) {
              console.log(`✅ Using cached result from previous addRelation worker: ${previousResult.result}`);
              return previousResult.result as string;
            }
          } catch (parseError) {
            console.error('Error parsing previous addRelation result:', parseError);
          }
        }

        // Default assumption for newly sent connection requests
        console.log(`📋 No previous result found, defaulting to 'invitePending'`);
        return 'invitePending'; // More accurate than 'inviteNotAccepted' for new requests
      } else {
        return 'inviteNotAccepted'
      }
    case 'proEmail':
      if (leadProfileUrl?.pro_email) {
        return 'hasProEmail';
      }
      return 'noProEmail'
    case 'sendEmail':
      const emailReply = await checkEmailReply(worker, campaign)
      if (emailReply?.result) {
        return emailReply.result as string;
      } else {
        return 'emailNoReply'
      }
    case 'sendLinkedinMessage':
      return Math.random() < 0.5 ? 'linkedinMessageReply' : 'linkedinMessageNoReply';
    default:
      return '';
  }
}

// Add worker to relation check batch by identity
function addToRelationCheckBatch(worker: any, leadProfileUrl: string, campaignUser: string): void {
  const identityId = worker.campaign_identity_id;
  console.log("yess-------");

  // Initialize batch for this identity if it doesn't exist
  if (!relationCheckBatches.has(identityId)) {
    relationCheckBatches.set(identityId, {
      requests: [],
      timeoutId: undefined
    });
  }

  const batch = relationCheckBatches.get(identityId)!;

  // Add this request to the batch
  batch.requests.push({
    worker,
    leadProfileUrl,
    campaignUser
  });

  console.log(`📦 Added worker ${worker.id} to batch for identity ${identityId}. Batch size: ${batch.requests.length}`);

  // Clear existing timeout and set new one
  if (batch.timeoutId) {
    clearTimeout(batch.timeoutId);
  }

  // Set timeout to send batch after BATCH_TIMEOUT_MS
  batch.timeoutId = setTimeout(() => {
    processBatchedRelationChecks(identityId);
  }, BATCH_TIMEOUT_MS);

  console.log(`⏰ Batch timeout set for identity ${identityId} (${BATCH_TIMEOUT_MS}ms)`);
}

// Process batched relation checks for a specific identity
async function processBatchedRelationChecks(identityId: string): Promise<void> {
  const batch = relationCheckBatches.get(identityId);

  if (!batch || batch.requests.length === 0) {
    console.log(`⚠️  No batch found or empty batch for identity ${identityId}`);
    return;
  }

  console.log(`🚀 Processing batched relation checks for identity ${identityId} with ${batch.requests.length} requests`);

  try {
    // Prepare batch request payload
    const batchPayload = {
      actions: batch.requests.map(req => ({
        workerId: req.worker.id,
        // type: 'checkConnectionRequest',
        type: "condition_accepted_invite",
        leadId: req.worker.lead_id,
        profile_url: req.leadProfileUrl,
        campaignId: req.worker.campaign_id
      })),
      callbackUrl: `${process.env.CALLBACK_BASE_URL || 'http://localhost:3000'}/pub/v1/campaigns/status-update`,
      campaignId: batch.requests[0]?.worker.campaign_id
    };
    const identityDetail = await IdentityService.findIdentityById(identityId);
    console.log("identityDetail------------------", identityDetail);
    let linkdinConnection;
    if ((identityDetail?.connection_requests as any)?.length > 0) {
      linkdinConnection = identityDetail?.connection_requests.find((r) => r.type == CONNECTION_REQUEST_TYPE.linkedin)

    }

    if (!linkdinConnection?.id) {
      return;
    }
    const url = `${process.env.LINKEDIN_URL}/api/v1/linkedin-campaign-worker/linkedin-batch-actions/${linkdinConnection?.id}`;
    console.log(batchPayload, 'batchPayload')
    console.log(`🌐 Making batched relation check API call to: ${url} with ${batchPayload.actions.length} checks`);

    // Fire and forget - don't wait for response
    axios.post(url, batchPayload).then((response) => {
      console.log(`📡 Batched relation check sent successfully for identity ${identityId} - Status: ${response.status}`);

      if (response.data.status === 'accepted') {
        console.log(`✅ Batch relation check accepted for identity ${identityId}`);
      } else {
        console.log(`⚠️  Batch relation check not accepted: ${response.data.message || 'Unknown reason'}`);
      }
    }).catch((err) => {
      console.error(`💥 Batched relation check error for identity ${identityId}:`, err.message || err);

      // Create fallback inbox entries for all requests in the batch
      batch.requests.forEach(req => {
        prisma.inbox.create({
          data: {
            from: req.campaignUser,
            to: req.worker.lead_id,
            type: 'relation_check_batch_error'
          },
        }).catch(dbErr => {
          console.error(`Error creating fallback inbox entry for worker ${req.worker.id}:`, dbErr);
        });
      });
    });

    console.log(`🚀 Batched relation check request sent (fire-and-forget) for identity ${identityId}`);

  } catch (err: any) {
    console.error(`💥 Batched relation check setup error for identity ${identityId}:`, err.message || err);
  } finally {
    // Clear the batch after processing
    relationCheckBatches.delete(identityId);
    console.log(`🧹 Cleared batch for identity ${identityId}`);
  }
}

// Helper function to find common previous worker of specific type
async function findCommonPreviousWorker(currentWorker: any, actionType: string): Promise<any | null> {
  console.log(`🔍 Looking for previous ${actionType} worker for lead ${currentWorker.lead_id} in campaign ${currentWorker.campaign_id}`);

  const previousWorker = await prisma.campaignWorker.findFirst({
    where: {
      campaign_id: currentWorker.campaign_id,
      lead_id: currentWorker.lead_id,
      type: actionType,
      execution_status: 'completed',
      executed_at: { lt: new Date() } // Must be executed before now
    },
    orderBy: { executed_at: 'desc' } // Get the most recent one
  });

  if (previousWorker) {
    console.log(`✅ Found previous ${actionType} worker: ${previousWorker.id} executed at ${previousWorker.executed_at}`);
  } else {
    console.log(`❌ No previous ${actionType} worker found for this lead`);
  }

  return previousWorker;
}

// Fire-and-forget version of checkRelationRequest (legacy - now uses batching)
async function checkRelationRequestFireAndForget(worker: any, leadProfileUrl: string, campaignUser: string): Promise<void> {
  console.log(`🔄 Legacy fire-and-forget relation check called for worker ${worker.id} - routing to batch system`);
  addToRelationCheckBatch(worker, leadProfileUrl, campaignUser);
}

// Legacy function kept for backward compatibility but made fire-and-forget
async function checkRelationRequest(worker: any, leadProfileUrl: string, campaignUser: string) {
  console.log(`⚠️  Legacy checkRelationRequest called for worker ${worker.id} - converting to batched fire-and-forget`);

  // Convert to batched fire-and-forget
  addToRelationCheckBatch(worker, leadProfileUrl, campaignUser);

  // Return immediate default result
  return {
    result: 'invitePending',
    meta: { mode: 'batched_fire_and_forget', note: 'Actual result will be updated asynchronously via batch processing' }
  };
}

async function checkEmailReply(worker: any, campaign: any) {
  try {
    // get identity email details
    const imapDetails = await prisma.emailIdenties.findFirst({
      where: {
        identity_id: worker.campaign_identity_id,
        key: "imap",
        status: true
      }
    })

    if (!imapDetails) {
      return {
        result: 'imap_failed',
        meta: { reason: 'IMAP details not found' }
      };
    }

    // Parse execution_result to get message_id
    let executionResult = null;
    try {
      executionResult = worker.execution_result ? JSON.parse(worker.execution_result) : null;
    } catch (parseError) {
      console.error('Error parsing execution_result:', parseError);
      return {
        result: 'emailNoReply'
      };
    }

    if (!executionResult || !executionResult.message_id) {
      return {
        result: 'emailNoReply'
      };
    }

    const response = await axios.post(
      `${process.env.LINKEDIN_URL}check-email-reply/${worker.campaign_identity_id}`, // change URL as needed
      {
        message_id: executionResult.message_id,
        imapDetails: imapDetails?.value
      }
    );

    if (response.data.status === 'success') {
      return {
        result: response.data.result
      };
    } else {
      return {
        result: 'emailNoReply'
      };
    }
  } catch (err: any) {
    return {
      result: 'emailNoReply'
    };
  }
}

async function leadDetails(leadId: string) {
  return await prisma.leads.findUnique({
    where: {
      id: leadId
    }
  });
}

async function nodeDetails(nodeId: string) {
  return await prisma.campaignNodes.findUnique({
    where: {
      id: nodeId
    }
  });
}

async function getFlowTrail(campaignId: string, leadId: string) {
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

  console.log(`📊 Flow for Campaign ${campaignId} and Lead ${leadId}:\n`, flow);
  return flow;
}

function getInboxTypeForAction(actionType: string): string {
  switch (actionType) {
    case 'visitProfile':
      return 'profile_enriched';
    case 'action_invitation':
      return 'relation_request_sent';
    case 'sendLinkedinMessage':
      return 'linkedin_message_sent';
    case 'linkedinFollowLead':
      return 'linkedin_follow_sent';
    default:
      return 'action_completed';
  }
}

// Function to enqueue next workers based on completed worker result
export async function enqueueNextWorkersFromResult(worker: any): Promise<void> {
  console.log(`🔍 Finding next nodes for worker ${worker.id} with result: "${worker.execution_cretirea}"`);

  const node = await prisma.campaignNodes.findUnique({
    where: { id: String(worker.execution_node) }
  });

  if (!node) {
    console.log(`❌ Node ${worker.execution_node} not found for worker ${worker.id}`);
    return;
  }

  console.log(`📝 Current node: ${node.label || node.id} (${node.type})`);

  const nextEdges = await prisma.campaignNodesEdges.findMany({
    where: { source_node_id: node.id },
  });

  console.log(`🔗 Found ${nextEdges.length} outgoing edges from node ${node.id}`);

  if (nextEdges.length > 0) {
    console.log(`📋 DEBUG: All edges from current node:`);
    nextEdges.forEach((edge, index) => {
      console.log(`  ${index + 1}. Edge ${edge.id}: ${edge.source_node_id} → ${edge.target_node_id}`);
      console.log(`     - Condition: "${edge.condition || 'none'}"`);
      console.log(`     - Wait time: ${edge.wait_time || 0} hours`);
    });
  }

  if (nextEdges.length === 0) {
    console.log(`✅ No next nodes found - workflow complete for this path`);
    return;
  }

  // Check if any edges have conditions
  const edgesWithConditions = nextEdges.filter(edge => edge.condition && edge.condition.trim() !== '');
  const edgesWithoutConditions = nextEdges.filter(edge => !edge.condition || edge.condition.trim() === '');

  console.log(`🔀 Conditional routing analysis:`);
  console.log(`  - Edges with conditions: ${edgesWithConditions.length}`);
  console.log(`  - Edges without conditions: ${edgesWithoutConditions.length}`);
  console.log(`  - Worker execution result: "${worker.execution_cretirea}"`);

  // Debug condition details
  if (edgesWithConditions.length > 0) {
    console.log(`🔍 Detailed condition analysis:`);
    edgesWithConditions.forEach((edge, index) => {
      console.log(`  ${index + 1}. Edge ${edge.id} condition: "${edge.condition}" → target: ${edge.target_node_id}`);
    });
  }

  let edgesToProcess: any[] = [];

  if (edgesWithConditions.length > 0 && worker.execution_cretirea) {
    // Find edges that match the worker's execution result
    const workerResult = String(worker.execution_cretirea).trim();
    console.log(`🎯 Matching against worker result: "${workerResult}"`);

    const matchingEdges = edgesWithConditions.filter(edge => {
      const edgeCondition = String(edge.condition).trim();
      const edgeLabel = String(edge.label).trim();

      //  const matches =   [CAMPAIGN_FLOW_ACTONS.condition_accepted_invite,CAMPAIGN_FLOW_ACTONS.condition_has_email,
      //       CAMPAIGN_FLOW_ACTONS.condition_has_phone_number,CAMPAIGN_FLOW_ACTONS.condition_is_email_verified,
      //     CAMPAIGN_FLOW_ACTONS.condition_link_clicked,CAMPAIGN_FLOW_ACTONS.condition_open_email,CAMPAIGN_FLOW_ACTONS.condition_open_message].includes(workerResult)
      // const matches = edgeCondition === workerResult;
      const matches = edgeCondition === workerResult && edgeLabel == "Yes";
      console.log(`  🔍 Edge ${edge.id} to ${edge.target_node_id}: condition "${edgeCondition}" ${matches ? '✅ MATCHES' : '❌ does not match'} result "${workerResult}"`);
      return matches;
    });

    if (matchingEdges.length > 0) {
      console.log(`✅ Found ${matchingEdges.length} matching conditional edges`);
      edgesToProcess = matchingEdges;
    } else {
      console.log(`⚠️  No conditional edges match the execution result "${workerResult}"`);

      // If no conditional edges match, check if there are fallback edges without conditions
      if (edgesWithoutConditions.length > 0) {
        console.log(`🔄 Using ${edgesWithoutConditions.length} fallback edges without conditions`);
        edgesToProcess = edgesWithoutConditions;
      } else {
        console.log(`🛑 No matching edges found - workflow stops here`);
        return;
      }
    }
  } else if (edgesWithConditions.length === 0) {
    // No conditional edges, process all edges
    console.log(`➡️  No conditional edges found, processing all ${nextEdges.length} edges`);
    edgesToProcess = nextEdges;
  } else {
    // Has conditional edges but no execution result
    console.log(`⚠️  Has conditional edges but worker execution result is null/empty`);

    if (edgesWithoutConditions.length > 0) {
      console.log(`🔄 Using ${edgesWithoutConditions.length} fallback edges without conditions`);
      edgesToProcess = edgesWithoutConditions;
    } else {
      console.log(`🛑 No fallback edges - workflow stops here (no result to match conditions)`);
      return;
    }
  }

  // Create next workers for matching edges
  console.log(`🚀 Creating workers for ${edgesToProcess.length} matching edges`);

  for (let i = 0; i < edgesToProcess.length; i++) {
    const edge = edgesToProcess[i];
    console.log(`\n🔄 Processing edge ${i + 1}/${edgesToProcess.length}: ${edge.id} to node ${edge.target_node_id}`);

    const targetNode = await prisma.campaignNodes.findUnique({
      where: { id: edge.target_node_id }
    });

    if (targetNode) {
      console.log(`📝 Target node: ${targetNode.label || targetNode.id} (${targetNode.type})`);

      // Check if a worker already exists for this edge
      const existingWorker = await prisma.campaignWorker.findFirst({
        where: {
          previous_worker_id: worker.id,
          execution_node: String(edge.target_node_id),
          execution_status: 'pending'
        }
      });

      if (existingWorker) {
        console.log(`⚠️  Worker already exists for edge to ${edge.target_node_id}, skipping`);
        continue;
      }

      // Calculate execution time with wait time
      const executionTime = new Date();
      const waitTimeHours = edge.wait_time ?? 0;
      executionTime.setHours(executionTime.getHours() + waitTimeHours);

      console.log(`⏰ Creating worker scheduled for: ${executionTime.toISOString()} (+${waitTimeHours} hours)`);

      try {
        const newWorker = await prisma.campaignWorker.create({
          data: {
            campaign_id: worker.campaign_id,
            campaign_identity_id: worker.campaign_identity_id,
            lead_id: worker.lead_id,
            execution_node: String(edge.target_node_id),
            previous_worker_id: String(worker.id),
            type: (targetNode as any)?.action_key,
            execution_cretirea: null,
            execution_time: executionTime,
            execution_status: 'pending',
            next_node_added: 'pending', // Initialize for future processing
          },
        });
        console.log("create----------------", 5);

        console.log(`✅ Worker created: ${newWorker.id} for node ${edge.target_node_id} (condition: ${edge.condition || 'none'})`);
      } catch (createError) {
        console.error(`❌ Error creating worker for node ${edge.target_node_id}:`, createError);
      }
    } else {
      console.log(`❌ Target node ${edge.target_node_id} not found`);
    }
  }

  console.log(`✅ Next worker enqueuing complete. Created workers for ${edgesToProcess.length} edges based on result "${worker.execution_cretirea}"`);
}

// API endpoint for updating worker statuses (callback from LinkedIn service)
export async function updateWorkerStatuses(statusUpdates: Array<{
  workerId: string;
  status: 'success' | 'failed';
  result?: string;
  meta?: any;
  profile_url?: string;
  leadId?: string;
  campaignId?: string;
  batchType?: string;
}>): Promise<{ success: boolean; updated: number; errors: any[] }> {
  console.log(`📡 Received status updates for ${statusUpdates.length} workers`);

  const results = {
    success: true,
    updated: 0,
    errors: [] as any[]
  };

  for (const update of statusUpdates) {
    try {
      console.log(`🔄 Updating worker ${update.workerId} with status: ${update.status}`);

      const worker = await prisma.campaignWorker.findUnique({
        where: { id: update.workerId }
      });

      if (!worker) {
        console.log(`❌ Worker ${update.workerId} not found`);
        results.errors.push({ workerId: update.workerId, error: 'Worker not found' });
        continue;
      }

      // Check if this is a batch relation check update
      const isRelationCheckUpdate = update.batchType === 'relation_check' ||
        update.profile_url ||
        (worker.type === 'action_invitation' &&
          ['inviteAccepted', 'inviteNotAccepted', 'invitePending', 'already_connected'].includes(update.result || ''));

      if (isRelationCheckUpdate) {
        console.log(`🔗 Processing relation check update for addRelation worker ${update.workerId} with result: ${update.result}`);

        if (update.status === 'success') {
          console.log(`✅ Processing successful relation check: ${update.result}`);

          // Find and update the original addRelation worker for this lead
          await updateAddRelationWorkerWithResult(
            worker.campaign_id,
            worker.lead_id,
            update.result || 'relation_checked',
            {
              profile_url: update.profile_url,
              checked_at: new Date().toISOString(),
              checked_by_worker: update.workerId,
              batch_check: true,
              ...update.meta
            }
          );

          // Update the worker with the actual relation result and mark for next node processing
          await prisma.campaignWorker.update({
            where: { id: update.workerId },
            data: {
              execution_cretirea: update.result || 'relation_checked',
              next_node_added: 'pending' // Now ready for next node processing with actual result
            }
          });

          console.log(`✅ AddRelation worker ${update.workerId} updated with result: ${update.result} and marked for next node processing`);

          // Create inbox entry for the relation check result
          const campaign = await prisma.campaign.findUnique({ where: { id: worker.campaign_id } });
          if (campaign && campaign.created_by) {
            await prisma.inbox.create({
              data: {
                from: campaign.created_by,
                to: worker.lead_id,
                type: mapRelationResultToInboxType(update.result || 'relation_checked'),
                message: JSON.stringify({
                  result: update.result,
                  profile_url: update.profile_url,
                  batch_check: true
                })
              },
            });
            console.log(`📥 Inbox entry created for relation check result: ${update.result}`);
          }

        } else {
          console.log(`❌ Processing failed relation check: ${update.result}`);

          // Update addRelation worker with failed status and default result
          await updateAddRelationWorkerWithResult(
            worker.campaign_id,
            worker.lead_id,
            'relation_check_failed',
            {
              error: update.result,
              checked_at: new Date().toISOString(),
              checked_by_worker: update.workerId,
              batch_check: true,
              ...update.meta
            }
          );

          // Update worker with failed check result and mark for next node processing
          await prisma.campaignWorker.update({
            where: { id: update.workerId },
            data: {
              execution_cretirea: 'inviteNotAccepted', // Default to not accepted on failed check
              next_node_added: 'pending' // Still process next nodes with default result
            }
          });

          console.log(`✅ AddRelation worker ${update.workerId} marked with default result due to failed check`);

          // Create inbox entry for failed check
          const campaign = await prisma.campaign.findUnique({ where: { id: worker.campaign_id } });
          if (campaign && campaign.created_by) {
            await prisma.inbox.create({
              data: {
                from: campaign.created_by,
                to: worker.lead_id,
                type: 'relation_check_failed',
                message: JSON.stringify({
                  error: update.result,
                  profile_url: update.profile_url,
                  batch_check: true
                })
              },
            });
          }
        }
      } else {
        // Regular worker status update (existing logic)
        console.log(`⚡ Processing regular worker status update for worker ${update.workerId}`);

        if (update.status === 'success') {
          await markWorkerAsCompleted(update.workerId, update.result || 'completed', update.meta || {});

          // Create inbox entry for successful actions
          const campaign = await prisma.campaign.findUnique({ where: { id: worker.campaign_id } });
          if (campaign && campaign.created_by) {
            await prisma.inbox.create({
              data: {
                from: campaign.created_by,
                to: worker.lead_id,
                type: getInboxTypeForAction(worker.type),
                message: update.meta?.messageDetails ? JSON.stringify(update.meta.messageDetails) : null
              },
            });
            console.log(`📥 Inbox entry created for ${worker.type}`);
          }

          // Mark for next node processing instead of immediate processing
          await prisma.campaignWorker.update({
            where: { id: update.workerId },
            data: { next_node_added: 'pending' }
          });

          console.log(`✅ Worker ${update.workerId} marked for next node processing by campaign engine`);

        } else {
          await markWorkerAsFailed(update.workerId, update.result || 'failed', update.meta || {});
        }
      }

      results.updated++;
      console.log(`✅ Worker ${update.workerId} updated successfully`);

    } catch (error) {
      console.error(`❌ Error updating worker ${update.workerId}:`, error);
      results.errors.push({ workerId: update.workerId, error: error });
      results.success = false;
    }
  }

  console.log(`📊 Status update complete: ${results.updated}/${statusUpdates.length} updated, ${results.errors.length} errors`);
  return results;
}

// Helper function to update addRelation worker with relation check result
async function updateAddRelationWorkerWithResult(
  campaignId: string,
  leadId: string,
  result: string,
  meta: any
): Promise<void> {
  console.log(`💾 Updating addRelation worker for campaign ${campaignId}, lead ${leadId} with result: ${result}`);

  try {
    // Find the most recent addRelation worker for this lead
    const addRelationWorker = await prisma.campaignWorker.findFirst({
      where: {
        campaign_id: campaignId,
        lead_id: leadId,
        type: 'action_invitation',
        execution_status: 'completed'
      },
      orderBy: { executed_at: 'desc' }
    });

    if (addRelationWorker) {
      // Update the addRelation worker with the relation check result
      await prisma.campaignWorker.update({
        where: { id: addRelationWorker.id },
        data: {
          execution_result: JSON.stringify({
            result: result,
            meta: meta
          })
        }
      });

      console.log(`✅ Updated addRelation worker ${addRelationWorker.id} with relation check result: ${result}`);
    } else {
      console.log(`⚠️  No addRelation worker found for campaign ${campaignId}, lead ${leadId}`);
    }

  } catch (error) {
    console.error(`❌ Error updating addRelation worker:`, error);
  }
}

// Helper function to map relation check results to inbox types
function mapRelationResultToInboxType(result: string): string {
  switch (result) {
    case 'accepted':
    case 'connection_accepted':
      return 'relation_request_accepted';
    case 'pending':
    case 'invite_pending':
      return 'relation_request_pending';
    case 'rejected':
    case 'not_accepted':
      return 'relation_request_not_accepted';
    case 'already_connected':
      return 'already_connected';
    case 'relation_check_failed':
    case 'failed':
      return 'relation_check_failed';
    default:
      return 'relation_request_checked';
  }
}

if (require.main === module) {
  console.log('🎬 Starting campaign worker engine...');
  console.log(`🧪 Execution mode: ${IMMEDIATE_EXECUTION ? 'TESTING (immediate execution)' : 'PRODUCTION (staggered execution)'}`);

  if (!IMMEDIATE_EXECUTION) {
    console.log('💡 For testing purposes, set IMMEDIATE_EXECUTION=true environment variable');
  }

  getFlowTrail('55fa973d-6033-4dcb-b312-d50a86aea60d', 'e7e49168-aa0c-4444-898f-5f62d84160bb');
  runAllCampaignWorkers()
    .then(() => {
      console.log('🎉 Campaign worker engine finished successfully.');
    })
    .catch((err) => {
      console.error('💥 Campaign worker engine error:', err);
      process.exit(1);
    });
}
