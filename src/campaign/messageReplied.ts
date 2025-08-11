import { PrismaClient } from '@prisma/client';
import { CAMPAIGN_FLOW_ACTONS, CONNECTION_REQUEST_TYPE } from '../config/constants';
import axios from 'axios';
import { GTMService } from '../services';
import IdentityService from "../services/identities.services"

const prisma = new PrismaClient();

export const checkRepliedMessage = async () => {
  try {

    console.log("check reply ");

    const inboxs = await prisma.inbox.findMany({
      where: {
        type: {
          in: [CAMPAIGN_FLOW_ACTONS.action_send_message,"linkedin_message_sent","send_message"], // You can add more values here if needed
        },
        has_replied: false,
      },
    });
console.log("inboxs----",inboxs);


    const workersByIdentity = new Map<string, any[]>();

    for (const inbox of inboxs) {
      console.log("qq");

      const identityId: any = inbox.identity_id;
      if (identityId && !workersByIdentity.has(identityId)) {
        workersByIdentity.set(identityId, []);
      }
      if (identityId) {
        workersByIdentity.get(identityId)!.push(inbox);
      }

    }

    for (const [identityId, inboxes] of workersByIdentity) {

      try {
        await processBatchForIdentity(identityId, inboxes);
        console.log(`✅ Successfully processed batch for identity ${identityId}`);
      } catch (error) {
        console.error(`❌ Error processing batch for identity ${identityId}:`, error);
      }
    }

    const actions = await Promise.all(
      inboxs.map(async (r) => {
        const lead = await prisma.leads.findUnique({
          where: { id: r.to }
        });

        let profile_url = null;
        if (lead?.profile_url) {
          try {
            const result = lead.profile_url;
            profile_url = result;
          } catch (err) {
            console.error('Failed to parse execution_result:', err);
          }
        }

        return {
          profile_url,
          leadId: r.to,
          type: "has_replied"
        };
      })
    );


    const url = `${process.env.LINKEDIN_URL}/api/v1/linkedin-campaign-worker/linkedin-batch-actions/d7142a08-5fa7-4d1a-8691-88dbd406072b`;


    // Prepare batch request payload
    const batchPayload = {
      actions: actions,
      // callbackUrl: `${process.env.CALLBACK_BASE_URL || 'http://localhost:3000'}/pub/v1/campaigns/status-update`,

    };

    // Fire and forget - don't wait for response
    // axios.post(url, batchPayload).then((response) => {

    //   console.log("response--", response);

    // }).catch((err) => {

    //   actions.forEach(async (action) => {

    //   });
    //   return;
    // });




  } catch (error) {
    console.log("error------", error);

  }
}


async function processBatchForIdentity(identityId: string, inboxes: any[]): Promise<void> {
  console.log(`\n🔍 Processing batch for identity ${identityId} with ${inboxes.length} workers`);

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

  console.log(`🔄 Analyzing ${inboxes.length} workers...`);






  if (inboxes.length > 0) {
    console.log(`\n⚡ Processing ${inboxes.length} action workers in batch...`);
    try {
      await handleBatchActionNodes(inboxes, identityId);
      console.log(`✅ Action batch processed successfully`);
    } catch (error) {
      console.error(`❌ Error processing action batch:`, error);
    }
  }

  console.log(`🎉 Batch processing complete for identity ${identityId}`);
}

export async function handleBatchActionNodes(inboxes: any[], identityId: string): Promise<void> {

  const actionsByType = new Map<string, any[]>();

  // Prepare batch actions for LinkedIn API
  const linkedinActions: any[] = [];
  const emailActions: any[] = [];
  const skippedWorkers: any[] = [];
  let processedWorkers = 0;

  for (const inbox of inboxes) {

const leadDetail = await prisma.leads.findFirst({where:{id:inbox?.to}})
    console.log("worker00", leadDetail);
    linkedinActions.push({
      type: "has_replied", profile_url: leadDetail?.profile_url ? leadDetail?.profile_url : leadDetail?.profile_url ,
      leadId: inbox?.to,
      workerId: inbox?.id
    })
    // linkedinActions()
  }



  // Send batch LinkedIn actions
  if (linkedinActions.length > 0) {
    console.log(`\n🚀 Sending ${linkedinActions.length} LinkedIn actions to batch processor...`);
    await processBatchLinkedInActions(linkedinActions, identityId);
  }



  if (linkedinActions.length === 0 && emailActions.length === 0) {
    console.log(`⚠️  No actions were prepared for batch processing`);
  }

  console.log(`✅ Batch action processing complete`);
}

async function processBatchLinkedInActions(actions: any[], identityId: string): Promise<void> {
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
      callbackUrl: `${process.env.CALLBACK_BASE_URL || 'http://localhost:3000'}/pub/v1/campaigns/reply-message`,

    };


    axios.post(url, batchPayload).then((response) => {
      const duration = Date.now() - startTime;
      console.log(`📡 LinkedIn batch request sent successfully in ${duration}ms - Status: ${response.status}`);
    }).catch((err) => {
      const duration = Date.now() - startTime;
      console.error(`💥 LinkedIn batch error after ${duration}ms:`, err.message || err);

      return;
    });

    // Immediately mark workers as 'processing' to avoid duplicate processing

    const duration = Date.now() - startTime;
    console.log(`🚀 LinkedIn batch request sent (fire-and-forget) in ${duration}ms`);
    console.log(`📡 Workers will be updated via callback when processing completes`);

  } catch (err: any) {
    const duration = Date.now() - startTime;
    console.error(`💥 LinkedIn batch setup error after ${duration}ms:`, err.message || err);

  }

  const totalDuration = Date.now() - startTime;
  console.log(`🏁 LinkedIn batch processing setup complete in ${totalDuration}ms`);
}
