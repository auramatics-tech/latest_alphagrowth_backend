import { CAMPAIGN_FLOW_ACTONS, CONNECTION_REQUEST_TYPE } from "../config/constants";
import { getRemainingActionCapacity, markWorkerAsCompleted, markWorkerAsFailed } from "./workerEngine";
import IdentityService from "../services/identities.services"
import gtmService from "../services/gtm.services"
import dns from 'dns/promises';

import { PrismaClient } from '@prisma/client';
import axios from "axios";
// import { sendMail } from "../../utils/gmail";
const prisma = new PrismaClient();
const BATCH_TIMEOUT_MS = 5000;

const relationCheckBatches = new Map<string, {
  requests: Array<{
    worker: any;
    leadProfileUrl: string;
    campaignUser: string;
  }>;
  timeoutId?: NodeJS.Timeout;
}>();
const messageCheckBatches = new Map<string, {
  requests: Array<{
    worker: any;
    leadProfileUrl: string;
    campaignUser: string;
  }>;
  timeoutId?: NodeJS.Timeout;
}>();


export async function handleBatchActionNodes(actionWorkers: any[], campaign: any, identityId: string): Promise<void> {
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



    // Handle proEmail specially - check lead's pro_email and create next nodes immediately
    if (actionType === CAMPAIGN_FLOW_ACTONS.condition_has_email) {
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

        } catch (error) {
          console.error(`❌ Error processing proEmail check ${worker.id}:`, error);
          await markWorkerAsFailed(worker.id, 'proemail_failed', { error: (error as Error).message });
        }
      }

      continue; // Skip normal action processing for proEmail checks
    }

    if (actionType === CAMPAIGN_FLOW_ACTONS.condition_has_phone_number) {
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


          const hasPhone = leadDetails.phone && leadDetails.phone.trim() !== '';

          const result = hasPhone ? CAMPAIGN_FLOW_ACTONS.condition_has_email : 'has_not_phone_number';

          await markWorkerAsCompleted(worker.id, result, {
            phone: leadDetails.phone,
            checked_at: new Date().toISOString()
          });

        } catch (error) {
          console.error(`❌ Error processing proEmail check ${worker.id}:`, error);
          await markWorkerAsFailed(worker.id, 'has_phone_failed', { error: (error as Error).message });
        }
      }

      continue; // Skip normal action processing for proEmail checks
    }
    if (actionType === CAMPAIGN_FLOW_ACTONS.condition_is_email_verified) {
      console.log(`📧 Processing ${workerNodes.length} proEmail checks - checking lead condition_is_email_verified`);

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
          let result: any = hasProEmail ? CAMPAIGN_FLOW_ACTONS.condition_is_email_verified : 'not_verified_email';
          if (result == CAMPAIGN_FLOW_ACTONS.condition_is_email_verified) {
            result = await isEmailDeliverable(leadDetails?.pro_email || '')
            console.log("result-------", result);
            if (result.valid) {
              result = CAMPAIGN_FLOW_ACTONS.condition_is_email_verified
            } else {
              result = "not_verified_email"
            }

          }

          console.log(`📧 Lead ${worker.lead_id} pro_email check: ${result} (email: ${leadDetails.pro_email || 'none'})`);

          // Mark proEmail check as completed with result
          await markWorkerAsCompleted(worker.id, result, {
            pro_email: leadDetails.pro_email,
            checked_at: new Date().toISOString()
          });

        } catch (error) {
          console.error(`❌ Error processing proEmail check ${worker.id}:`, error);
          await markWorkerAsFailed(worker.id, 'condition_is_email_verified_failed', { error: (error as Error).message });
        }
      }

      continue; // Skip normal action processing for proEmail checks
    }

    if (actionType === 'proEmail') {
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

    if (actionType == CAMPAIGN_FLOW_ACTONS.condition_accepted_invite) {

      for (const { worker, node } of workerNodes) {
        console.log("check invititation accepted ", worker);
        const leadDetails = await prisma.leads.findUnique({
          where: { id: worker.lead_id }
        });
        if (!leadDetails) {
          console.log(`❌ Lead ${worker.lead_id} not found`);
          await markWorkerAsFailed(worker.id, 'lead_not_found', { reason: 'Lead not found in database' });
          continue;
        }


        if (leadDetails?.profile_url) {
          console.log(`📋 Adding addRelation worker ${worker.id} to relation check batch`);
          addToRelationCheckBatch(worker, leadDetails.profile_url, campaign.id);

          // Mark as relation check pending
          // await prisma.campaignWorker.update({
          //   where: { id: worker.id },
          //   data: { next_node_added: 'relation_check_pending' }
          // });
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
      }

    }

    if (actionType == CAMPAIGN_FLOW_ACTONS.condition_open_message) {

      for (const { worker, node } of workerNodes) {
        console.log("check message open ", worker);
        const leadDetails = await prisma.leads.findUnique({
          where: { id: worker.lead_id }
        });
        if (!leadDetails) {
          console.log(`❌ Lead ${worker.lead_id} not found`);
          await markWorkerAsFailed(worker.id, 'lead_not_found', { reason: 'Lead not found in database' });
          continue;
        }


        if (leadDetails?.profile_url) {
          console.log(`📋 Adding addRelation worker ${worker.id} to relation check batch`);
          messageOpenCheckBatch(worker, leadDetails.profile_url, campaign.id);

          // Mark as relation check pending
          // await prisma.campaignWorker.update({
          //   where: { id: worker.id },
          //   data: { next_node_added: 'relation_check_pending' }
          // });
        } else {
          console.log(`⚠️  No profile URL for addRelation worker ${worker.id}, marking as failed`);
          await prisma.campaignWorker.update({
            where: { id: worker.id },
            data: {
              next_node_added: 'failed',
              execution_cretirea: 'messageNotOpened' // Default to not accepted
            }
          });
        }
      }

    }
    // Get remaining capacity for this action type
    const remainingCapacity = await getRemainingActionCapacity(identityId, actionType);
    console.log(`📊 Remaining capacity for ${actionType}: ${remainingCapacity}`);

    // comment to uncomment
    if (remainingCapacity <= 0) {
      console.log(`🚫 No remaining capacity for ${actionType}, rescheduling all ${workerNodes.length} workers to next day`);
      // Reschedule all workers to next day instead of marking as failed
      for (const { worker } of workerNodes) {
        await rescheduleWorkerToNextDay(worker.id, 'action_limit_exceeded', {
          reason: `Daily limit exceeded for ${actionType}, rescheduled to next day`,
          actionType: actionType
        });
        skippedWorkers.push(worker);
      }
      continue;
    }

    // Limit workers to remaining capacity
    const allowedWorkers = workerNodes.slice(0, remainingCapacity);
    const exceededWorkers = workerNodes.slice(remainingCapacity);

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


    for (const { worker, node } of allowedWorkers) {
      processedWorkers++;
      console.log(`📝 Processing worker ${processedWorkers}: ${worker.id}`);

      const leadDetails = await prisma.leads.findUnique({
        where: { id: worker.lead_id }
      });
      const gtmDetail: any = await gtmService.findGTMStrategyById(campaign.gtmId)

      if (!leadDetails) {
        console.log(`⚠️  Lead ${worker.lead_id} not found, skipping worker ${worker.id}`);
        await markWorkerAsFailed(worker.id, 'lead_not_found', { reason: 'Lead not found in database' });
        skippedWorkers.push(worker);
        continue;
      }

      console.log(`👤 Lead found: ${leadDetails.id}`);

      if (actionType === 'visitProfile' || actionType === 'action_invitation' ||
        actionType === 'sendLinkedinMessage' || actionType === 'linkedinFollowLead' || actionType === 'action_list_post' || [CAMPAIGN_FLOW_ACTONS.action_visit_profile, CAMPAIGN_FLOW_ACTONS.action_invitation, CAMPAIGN_FLOW_ACTONS.action_send_message, CAMPAIGN_FLOW_ACTONS.action_ai_voice_message].includes(actionType)) {

        if (leadDetails.profile_url) {
          const action: any = {
            workerId: worker.id,
            type: actionType,
            leadId: worker.lead_id,
            profile_url: leadDetails.profile_url,
            first_name: leadDetails.first_name,
            Company: gtmDetail?.business?.companyName,
            Industry: gtmDetail?.business?.industry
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

          if (actionType === 'action_ai_voice_message' || actionType == CAMPAIGN_FLOW_ACTONS.action_ai_voice_message) {


            const nodeDetails = await prisma.campaignNodes.findUnique({
              where: { id: node.id }
            });

            console.log("action---------", nodeDetails);
            // action.messageDetails = nodeDetails?.message;
            action.messageDetails = { type: "recording", attachmentFilePath: node.audio_file }
            console.log(`💬 Added message details for LinkedIn message`);
          }

          linkedinActions.push(action);
          console.log(`📌 Added to LinkedIn batch: ${actionType}`);
        } else {
          console.log(`⚠️  No profile URL for lead ${worker.lead_id}, skipping ${actionType}`);
          await markWorkerAsFailed(worker.id, 'no_profile_url', { reason: 'Profile URL not found' });
          skippedWorkers.push(worker);
        }
      } else if (actionType === 'sendEmail' || actionType == CAMPAIGN_FLOW_ACTONS.action_send_email) {
        if (leadDetails.pro_email) {
          const nodeDetails = await prisma.campaignNodes.findUnique({
            where: { id: node.id }
          });
          // const gtmDetail:any = await  gtmService.findGTMStrategyById(campaign.gtmId)

          console.log("gtmDetail--- industry", gtmDetail?.business?.companyName);
          emailActions.push({
            workerId: worker.id,
            type: actionType,
            leadId: worker.lead_id,
            email: leadDetails.pro_email,
            emailDetails: nodeDetails?.message,
            // Add lead details for template personalization
            ...leadDetails, // This will spread all lead properties
            Company: gtmDetail?.business?.companyName,
            Industry: gtmDetail?.business?.industry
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
      return;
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
    const smtpDetails = await prisma.identity_connection_request.findFirst({
      where: {
        identity_id: identityId,
        type: { in: ["SMTP/IMAP", "gmail"] }
      }
    });

    if (smtpDetails?.type == "gmail") {
      let emailSettings;
      try {
        console.log("smtpDetails.connection_data-------", smtpDetails.connection_data);

        emailSettings = typeof smtpDetails.connection_data === 'string'
          ? JSON.parse(smtpDetails.connection_data)
          : smtpDetails.connection_data;
      } catch (parseError) {
        console.error(`❌ Error parsing SMTP details:`, parseError);
        for (const action of actions) {
          await markWorkerAsFailed(action.workerId, 'email_failed', { reason: 'Invalid SMTP configuration' });
        }
        return;
      }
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
        callbackUrl: `${process.env.CALLBACK_BASE_URL || 'http://localhost:3000'}/pub/v1/campaigns/status-update`,
      };
      actionSendMailByIds(smtpDetails, batchRequest)
      return;
    }


    if (!smtpDetails) {
      console.log(`❌ SMTP details not found for identity ${identityId}`);
      for (const action of actions) {
        console.log(`❌ Marking worker ${action.workerId} as failed - no SMTP details`);
        await markWorkerAsFailed(action.workerId, 'email_failed', { reason: 'SMTP details not found' });
      }
      return;
    }

    console.log(`✅ SMTP details found for identity ${identityId}`);

    const url = `${process.env.LINKEDIN_URL}/api/v1/email-campaign-worker`;
    console.log(`🌐 Making API call to: ${url}`);

    // Parse email settings from JSON string
    let emailSettings;
    try {
      console.log("smtpDetails.connection_data-------", smtpDetails.connection_data);

      emailSettings = typeof smtpDetails.connection_data === 'string'
        ? JSON.parse(smtpDetails.connection_data)
        : smtpDetails.connection_data;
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
      callbackUrl: `${process.env.CALLBACK_BASE_URL || 'http://localhost:3000'}/pub/v1/campaigns/status-update`,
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


function addToRelationCheckBatch(worker: any, leadProfileUrl: string, campaignUser: string): void {
  const identityId = worker.campaign_identity_id;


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

function messageOpenCheckBatch(worker: any, leadProfileUrl: string, campaignUser: string): void {
  const identityId = worker.campaign_identity_id;
  console.log("yess-------");

  // Initialize batch for this identity if it doesn't exist
  if (!messageCheckBatches.has(identityId)) {
    messageCheckBatches.set(identityId, {
      requests: [],
      timeoutId: undefined
    });
  }

  const batch = messageCheckBatches.get(identityId)!;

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
    processBatchedMessageChecks(identityId);
  }, BATCH_TIMEOUT_MS);

  console.log(`⏰ Batch timeout set for identity ${identityId} (${BATCH_TIMEOUT_MS}ms)`);
}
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
            identity_id: req.worker.campaign_identity_id,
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


async function processBatchedMessageChecks(identityId: string): Promise<void> {
  const batch = messageCheckBatches.get(identityId);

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
        type: CAMPAIGN_FLOW_ACTONS.condition_open_message,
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
            type: CAMPAIGN_FLOW_ACTONS.condition_open_message,
            identity_id: req.worker.campaign_identity_id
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


function isValidEmailSyntax(email: string) {
  // Simple and practical regex for email syntax
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return regex.test(email);
}

export async function isEmailDeliverable(email: string) {
  // Step 1: Check syntax
  if (!isValidEmailSyntax(email)) {
    return { valid: false, reason: 'Invalid email syntax' };
  }

  // Step 2: Extract domain and check MX records
  const domain = email.split('@')[1];

  try {
    const mxRecords = await dns.resolveMx(domain);
    if (mxRecords && mxRecords.length > 0) {
      return { valid: true, reason: 'Syntax valid and MX records found' };
    } else {
      return { valid: false, reason: 'No MX records found for domain' };
    }
  } catch (err) {
    return { valid: false, reason: 'DNS lookup failed or domain does not exist' };
  }
}


export async function actionSendMailByIds(smtpDetails: any, batchRequest: any) {

  const { campaignId, emailSettings, recipients, callbackUrl } = batchRequest;
  if (!campaignId || !emailSettings || !recipients || !Array.isArray(recipients) || recipients.length === 0) {
    return
  }
  processEmailCampaignAsync(campaignId, emailSettings, recipients, callbackUrl);
}


export const processEmailCampaignAsync = async (
  campaignId: any,
  emailSettings: any,
  recipients: any[],
  callbackUrl?: any
): Promise<void> => {
  const results: any[] = [];

  try {
    console.log(`Starting async email campaign ${campaignId} with ${recipients.length} recipients`);
 
    for (const recipient of recipients) {
      try {
        // Skip invalid emails
        if (!recipient.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient.email)) {
          console.log(`Skipping invalid email address for recipient: ${JSON.stringify(recipient)}`);
          results.push({
            workerId: recipient.workerId,
            email: recipient.email || 'invalid-email',
            status: 'failed',
            error: 'Invalid email address',
            leadId: recipient.leadId
          });
          continue;
        }

        // Extract subject & body
        let subject = recipient.emailContent?.subject ||
          recipient.emailDetails?.subject ||
          emailSettings.subject || 'No Subject';

        let body = recipient.emailContent?.message ||
          recipient.emailDetails?.message ||
          emailSettings.body || 'No content';

        // Add tracking pixel
        const trackingPixelUrl = `http://65.1.90.62:7001/pub/v1/campaigns/update-email-open/${campaignId}/${recipient.leadId}/${recipient.workerId}`;
        body += `
          <div style="width:1px; height:1px; overflow:hidden; visibility:hidden;">
            <img src="${trackingPixelUrl}" width="1" height="1" alt="Tracking Pixel" />
          </div>
        `;

        // Replace template variables
        const templateVars = {
          first_name: recipient.first_name || '',
          last_name: recipient.last_name || '',
          name: `${recipient.first_name || ''} ${recipient.last_name || ''}`.trim(),
          Company: recipient.Company || '',
          Industry: recipient.Industry || '',
          email: recipient.email || ''
        };

        Object.entries(templateVars).forEach(([key, value]) => {
          const regexDouble = new RegExp(`\\{\\{${key}\\}\\}`, 'gi');
          const regexSingle = new RegExp(`\\{${key}\\}`, 'gi');
          subject = subject.replace(regexDouble, value);
          subject = subject.replace(regexSingle, value);
          body = body.replace(regexDouble, value);
          body = body.replace(regexSingle, value);
        });

        const fromAddress = emailSettings.data.email || emailSettings.email;

        // await sendMail(fromAddress, recipient.email, subject, body);
let  messageDetails = {subject:subject,message :body}
        console.log(`Email sent to ${recipient.email} (Lead: ${recipient.leadId})`);
        results.push({
          workerId: recipient.workerId,
          email: recipient.email,
          status: 'success',
          leadId: recipient.leadId,
          messageDetails
        });

        await new Promise(resolve => setTimeout(resolve, 2000 + Math.random() * 3000));

      } catch (error) {
        console.log(`Error sending email to ${recipient.email} (Lead: ${recipient.leadId}):`, error);
        results.push({
          workerId: recipient.workerId,
          email: recipient.email,
          status: 'failed',
          error: (error as Error).message,
          leadId: recipient.leadId
        });
      }
    }

    if (callbackUrl) {
      await sendCallback(callbackUrl, campaignId, results);
    }

    console.log(`Email campaign ${campaignId} completed: ${results.filter(r => r.status === 'success').length}/${results.length} sent`);

  } catch (error) {
    console.log(`Error in async email campaign ${campaignId}:`, error);

    if (callbackUrl) {
      const errorResults: any[] = recipients.map(recipient => ({
        workerId: recipient.workerId,
        email: recipient.email,
        status: 'failed',
        error: (error as Error).message,
        leadId: recipient.leadId
      }));
      await sendCallback(callbackUrl, campaignId, errorResults);
    }
  }
};


const sendCallback = async (callbackUrl: string, campaignId: string, results: any[]): Promise<void> => {
  try {
    const response = await axios.post(callbackUrl, {
      campaignId,
      statusUpdates: results.map(result => ({
        workerId: result.workerId,
        status: result.status,
        result: result.status === 'success' ? 'email_sent' : 'email_failed',
        meta: {
          email: result.email,
          leadId: result.leadId,
          messageId: result.messageId,
          error: result.error,
          messageDetails :result.messageDetails
        }
      }))
    });
   console.log(`Email campaign callback sent successfully for campaign ${campaignId}`);
  } catch (error) {
     console.log(`Failed to send email campaign callback for campaign ${campaignId}:`, error);
  }
};
