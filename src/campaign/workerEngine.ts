import { PrismaClient } from '@prisma/client';
import axios from 'axios';
import { CAMPAIGN_FLOW_ACTONS, CONNECTION_REQUEST_TYPE } from '../config/constants';
import IdentityService from "../services/identities.services"
import { handleBatchActionNodes } from './handleActionOfNode';
import dns from 'dns/promises';
import { campaignLeadsList } from '../services/audience.service';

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



  const actionType: any = startNode?.action_key;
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
    console.log("startNode--", startNode);

    const startedLeadIds = await prisma.campaignWorker.findMany({
      where: {
        campaign_id: campaignId,
        execution_node: startNode.id
        // campaign_identity_id: identity.identity_id,
      },
      select: { lead_id: true },
    });

    const startedIds = startedLeadIds.map(w => w.lead_id);
    console.log(`🚫 Excluding ${startedIds.length} leads already started`);


    // const leads = await prisma.campaignLeads.findMany({
    //   where: {
    //     campaign_id: campaignId,
    //     lead_id: {
    //       notIn: startedIds,
    //     },
    //   },
    //   take: maxleadsPerBatch,
    //   include: {
    //     lead: true, // include the related lead data
    //   },
    // });

    const leads = await campaignLeadsList(campaignId,startedIds)

    console.log(`👥 Found ${leads?.length} available leads for processing`, leads);

    if (leads?.length === 0) {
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
          execution_node: String(startNode.id),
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

export async function getRemainingActionCapacity(identityId: string, actionType: string): Promise<number> {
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


  if (completedWorkersNeedingNextNodes.length > 0) {

    console.log(`📊 Worker breakdown:completedWorkersNeedingNextNodes  others`);

    // Process other workers normally (they have immediate results)
    if (completedWorkersNeedingNextNodes.length > 0) {
      console.log(`\n⚡ Processing ${completedWorkersNeedingNextNodes.length} workers with immediate results...`);

      for (const worker of completedWorkersNeedingNextNodes) {
        try {
          console.log(`\n⏭️  Processing next nodes for completed worker: ${worker.id} (type: ${worker.type}, result: ${worker.execution_cretirea})`);
          await enqueueNextWorkersFromResult(worker);
          console.log("--------------");

          await markNodeCompleteIfWorkersMatchLeads(worker.execution_node)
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
  // markCampaignNodesCompleteIfWorkersMatchLeads(campaign.id)
  console.log(`🏁 Completed processing all ${processedBatches} batches for campaign ${campaign.id}`);
}


async function markNodeCompleteIfWorkersMatchLeads(nodeId: string) {
  // 1. Get the CampaignNode to find campaign_id
  const node = await prisma.campaignNodes.findUnique({
    where: { id: nodeId },
    select: { campaign_id: true },
  });

  if (!node) {
    console.log(`Node with ID ${nodeId} not found.`);
    return;
  }

  const campaignId = node.campaign_id;

  // 2. Count leads for the campaign
  // let  totalLeads = await prisma.campaignLeads.count({
  //   where: { campaign_id: campaignId },
  // });
  let  totalLeads
    const leads:any = await campaignLeadsList(campaignId)
totalLeads = leads?.length
  // 3. Count workers for this campaign and this node
  const totalWorkersForNode = await prisma.campaignWorker.count({
    where: {
      campaign_id: campaignId,
      execution_node: nodeId,
    },
  });

  // 4. Compare and update only that node
  if (totalLeads > 0 && totalLeads === totalWorkersForNode) {
    await prisma.campaignNodes.update({
      where: { id: nodeId },
      data: { status: "completed" },
    });

    console.log(`Node ${nodeId} marked as completed.`);
  } else {
    console.log(
      `Node ${nodeId} not complete: ${totalWorkersForNode}/${totalLeads} processed.`
    );
  }
}

export async function enqueueNextWorkersFromResult(worker: any): Promise<void> {
  console.log(`🔍 Finding next nodes for worker ${worker.id} with result: "${worker.execution_cretirea}"`);

  const node = await prisma.campaignNodes.findUnique({
    where: { id: String(worker.execution_node) }
  });

  if (!node) {
    console.log(`❌ Node ${worker.execution_node} not found for worker ${worker.id}`);
    return;
  }

  const conditrionsAction = [CAMPAIGN_FLOW_ACTONS.condition_accepted_invite, CAMPAIGN_FLOW_ACTONS.condition_has_email, CAMPAIGN_FLOW_ACTONS.condition_has_phone_number, CAMPAIGN_FLOW_ACTONS.condition_open_message, CAMPAIGN_FLOW_ACTONS.condition_open_email, CAMPAIGN_FLOW_ACTONS.condition_is_email_verified];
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
    console.log("update campaign lead", node.id, "l-", worker.lead_id);

    const campaignLead = await prisma.campaignLeads.findFirst({
      where: {

        campaign_id: worker.campaign_id || '',
        lead_id: worker.lead_id,

      },
    });

    if (campaignLead) {
      // Step 2: Update using the id
      await prisma.campaignLeads.update({
        where: { id: campaignLead.id },
        data: { is_completed: true },
      });
    }
    console.log(`✅ No next nodes found - workflow complete for this path`);
    return;
  }

  // Check if any edges have conditions
  const edgesWithConditions = nextEdges.filter(edge => edge.condition && edge.condition.trim() !== '');
  const edgesWithoutConditions = nextEdges.filter(edge => !edge.condition || edge.condition.trim() === '');



  let edgesToProcess: any[] = [];

  if (conditrionsAction.includes((node as any)?.action_key)) {
    if (worker.type == worker.execution_cretirea) {
      edgesToProcess = nextEdges.filter(n => n.label == 'Yes' || n.condition == "true");
      console.log(" condition yes-------");
    } else {
      console.log(" condition no------");
      edgesToProcess = nextEdges.filter(n => n.label == 'No' || n.condition == "false");
    }
  } else {
    console.log("non condition---------");

    edgesToProcess = nextEdges
  }

  // Create next workers for matching edges
  console.log(`🚀 Creating workers for ${edgesToProcess.length} matching edges`);
  console.log("edgesToProcess", edgesToProcess);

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
      console.log("targetNode---", targetNode.wait_node_time);

      // Calculate execution time with wait time
      const executionTime = new Date();
      // const waitTimeHours = edge.wait_time ?? 0;

      // executionTime.setHours(executionTime.getHours() + waitTimeHours);
      const waitTimeMinutes = targetNode.wait_node_time ? 0 : 0;
      executionTime.setMinutes(executionTime.getMinutes() + waitTimeMinutes);


      console.log(`⏰ Creating worker scheduled for: ${executionTime.toISOString()} (+${waitTimeMinutes} mintues)`);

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
        console.log("create----------------", 5,newWorker);

        // console.log(`✅ Worker created: ${newWorker.id} for node ${edge.target_node_id} (condition: ${edge.condition || 'none'})`);
      } catch (createError) {
        console.error(`❌ Error creating worker for node ${edge.target_node_id}:`, createError);
      }
    } else {
      console.log(`❌ Target node ${edge.target_node_id} not found`);
    }
  }

  console.log(`✅ Next worker enqueuing complete. Created workers for ${edgesToProcess.length} edges based on result "${worker.execution_cretirea}"`);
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

export async function markWorkerAsFailed(workerId: string, result: string | null, meta: any | null): Promise<void> {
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

export async function markWorkerAsCompleted(workerId: string, result: string | null, meta: any | null): Promise<void> {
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
