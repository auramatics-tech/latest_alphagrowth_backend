import axios from 'axios';
import { PrismaClient } from '@prisma/client';
import logger from './logger';
import config from './config';
import { CampaignData, LeadProfile, NodeData, Outcome, WorkerData } from './types';
import { getLeadDetails, getNodeDetails, makeApiRequest, safeJsonParse, validateLeadProfile } from './utils';

const prisma = new PrismaClient();

// Define response interfaces for type safety
interface ApiResponse {
  status: string;
  reason?: string;
  result?: string;
  visited_url?: string;
  message_id?: string;
}

/**
 * Run the appropriate action based on node type
 */
export async function runNodeAction(
  node: NodeData,
  worker: WorkerData,
  campaign: CampaignData
): Promise<Outcome> {
  try {
    logger.info(`Running action for node type: ${node.type}, worker: ${worker.id}`);

    const leadProfile = await getLeadDetails(worker.lead_id);
    if (!leadProfile) {
      return {
        result: `${node.type}_failed`,
        meta: { reason: 'Lead profile not found' }
      };
    }

    switch (node.type) {
      case 'visitProfile':
        return await visitProfile(worker, leadProfile, campaign);
      case 'action_invitation':
        return await addRelation(worker, leadProfile, campaign);
      case 'sendEmail':
        return await sendEmail(worker, leadProfile, campaign);
      case 'sendLinkedinMessage':
        return await sendLinkedinMessage(worker, leadProfile, campaign);
      case 'linkedinFollowLead':
        return await linkedinFollowLead(worker, leadProfile, campaign);
      case 'wait':
        return { result: 'wait_done', meta: {} };
      default:
        logger.warn(`Unknown node type: ${node.type}`);
        return {
          result: 'unknown_action',
          meta: { node_type: node.type }
        };
    }
  } catch (error) {
    logger.error(`Error running node action: ${(error as Error).message}`);
    return {
      result: 'action_error',
      meta: { error: (error as Error).message }
    };
  }
}

/**
 * Evaluate conditions for conditional nodes
 */
export async function evaluateCondition(
  type: string,
  prevResult: Record<string, any> | null,
  worker: WorkerData,
  campaign: CampaignData
): Promise<string> {
  try {
    logger.info(`Evaluating condition for type: ${type}, worker: ${worker.id}`);

    const leadProfile = await getLeadDetails(worker.lead_id);
    if (!leadProfile) {
      logger.warn(`Lead profile not found for evaluation: ${worker.lead_id}`);
      return 'error';
    }

    switch (type) {
      case 'action_invitation':
        return await checkRelationRequestStatus(worker, leadProfile, campaign);
      case 'proEmail':
        return leadProfile.pro_email ? 'hasProEmail' : 'noProEmail';
      case 'sendEmail':
        return await checkEmailReplyStatus(worker, campaign);
      case 'sendLinkedinMessage':
        // This should be replaced with actual implementation
        logger.warn('Using random outcome for linkedinMessage reply check');
        return Math.random() < 0.5 ? 'linkedinMessageReply' : 'linkedinMessageNoReply';
      default:
        logger.warn(`Unknown condition type: ${type}`);
        return 'unknown';
    }
  } catch (error) {
    logger.error(`Error evaluating condition: ${(error as Error).message}`);
    return 'error';
  }
}

/**
 * Visit a lead's LinkedIn profile
 */
async function visitProfile(
  worker: WorkerData,
  leadProfile: LeadProfile,
  campaign: CampaignData
): Promise<Outcome> {
  try {
    // Validate the profile URL
    if (!validateLeadProfile(leadProfile, 'profile_url')) {
      return {
        result: 'visit_failed',
        meta: { reason: 'Invalid or missing profile URL' }
      };
    }

    const url = `${config.api.linkedinUrl}linkedin-visit-profile/${worker.campaign_identity_id}`;
    const response = await makeApiRequest<ApiResponse>(url, 'POST', {
      profile_url: leadProfile.profile_url
    });

    if (response.status === 'success') {
      // Record the interaction
      await prisma.inbox.create({
        data: {
          identity_id : worker.campaign_identity_id,
          from: campaign.created_by,
          to: worker.lead_id,
          type: 'profile_enriched'
        },
      });

      return {
        result: 'visited',
        meta: { visited_url: response.visited_url }
      };
    } else {
      return {
        result: 'visit_failed',
        meta: { reason: response.reason || 'Unknown' }
      };
    }
  } catch (error) {
    logger.error(`Error visiting profile: ${(error as Error).message}`);
    return {
      result: 'visit_error',
      meta: { error: (error as Error).message }
    };
  }
}

/**
 * Send a connection request to a lead
 */
async function addRelation(
  worker: WorkerData,
  leadProfile: LeadProfile,
  campaign: CampaignData
): Promise<Outcome> {
  try {
    // Validate the profile URL
    if (!validateLeadProfile(leadProfile, 'profile_url')) {
      return {
        result: 'relation_request_sent_failed',
        meta: { reason: 'Invalid or missing profile URL' }
      };
    }

    const url = `${config.api.linkedinUrl}linkedin-add-relation/${worker.campaign_identity_id}`;
    const response = await makeApiRequest<ApiResponse>(url, 'POST', {
      profile_url: leadProfile.profile_url
    });

    if (response.status === 'success') {
      // Record the interaction
      await prisma.inbox.create({
        data: {
                    identity_id : worker.campaign_identity_id,
          from: campaign.created_by,
          to: worker.lead_id,
          type: 'relation_request_sent'
        },
      });

      return {
        result: 'relation_request_sent',
        meta: { visited_url: response.visited_url }
      };
    } else {
      return {
        result: 'relation_request_sent_failed',
        meta: { reason: response.reason || 'unknown' }
      };
    }
  } catch (error) {
    logger.error(`Error adding relation: ${(error as Error).message}`);
    return {
      result: 'relation_request_sent_error',
      meta: { error: (error as Error).message }
    };
  }
}

/**
 * Check the status of a connection request
 */
async function checkRelationRequestStatus(
  worker: WorkerData,
  leadProfile: LeadProfile,
  campaign: CampaignData
): Promise<string> {
  try {
    if (!leadProfile.profile_url) {
      logger.warn(`No profile URL for lead: ${worker.lead_id}`);
      return 'inviteNotAccepted';
    }

    const url = `${config.api.linkedinUrl}linkedin-check-relation-request/${worker.campaign_identity_id}`;
    const response = await makeApiRequest<ApiResponse>(url, 'POST', {
      profile_url: leadProfile.profile_url
    });

    if (response.status === 'success') {
      // Record the status
      await prisma.inbox.create({
        data: {
                    identity_id : worker.campaign_identity_id,
          from: campaign.created_by,
          to: worker.lead_id,
          type: response.result || 'relation_status_unknown'
        },
      });
      return response.result || 'inviteNotAccepted';
    } else {
      // Record failure
      await prisma.inbox.create({
        data: {
                    identity_id : worker.campaign_identity_id,
          from: campaign.created_by,
          to: worker.lead_id,
          type: 'relation_request_not_accepted'
        },
      });
      return 'inviteNotAccepted';
    }
  } catch (error) {
    logger.error(`Error checking relation request: ${(error as Error).message}`);
    // Record error
    await prisma.inbox.create({
      data: {
                  identity_id : worker.campaign_identity_id,
        from: campaign.created_by,
        to: worker.lead_id,
        type: 'relation_request_not_accepted'
      },
    });
    return 'inviteNotAccepted';
  }
}

/**
 * Send an email to a lead
 */
async function sendEmail(
  worker: WorkerData,
  leadProfile: LeadProfile,
  campaign: CampaignData
): Promise<Outcome> {
  try {
    if (!leadProfile.pro_email) {
      return {
        result: 'email_failed',
        meta: { reason: 'Email address not found' }
      };
    }

    // Get email content from node
    const emailNode = await getNodeDetails(worker.execution_node);
    if (!emailNode) {
      return {
        result: 'email_failed',
        meta: { reason: 'Email node details not found' }
      };
    }

    // Get SMTP settings for this identity
    const smtpDetails = await prisma.emailIdenties.findFirst({
      where: {
        identity_id: worker.campaign_identity_id,
        key: "smtp",
        status: true
      }
    });

    if (!smtpDetails) {
      return {
        result: 'email_failed',
        meta: { reason: 'SMTP details not found' }
      };
    }

    const url = `${config.api.linkedinUrl}send-email/${worker.campaign_identity_id}`;
    const response = await makeApiRequest<ApiResponse>(url, 'POST', {
      email: leadProfile.pro_email,
      emailDetails: JSON.stringify(emailNode.message || {}),
      smtpDetails: smtpDetails.value
    });

    if (response.status === 'success') {
      // Record the email
      await prisma.inbox.create({
        data: {
                    identity_id : worker.campaign_identity_id,
          from: campaign.created_by,
          to: worker.lead_id,
          type: 'email_sent',
          message: JSON.stringify(emailNode.message)
        },
      });

      return {
        result: 'emailSent',
        meta: { message_id: response.message_id }
      };
    } else {
      return {
        result: 'email_failed',
        meta: { reason: response.reason || 'unknown' }
      };
    }
  } catch (error) {
    logger.error(`Error sending email: ${(error as Error).message}`);
    return {
      result: 'email_failed',
      meta: { error: (error as Error).message }
    };
  }
}

/**
 * Check if an email has been replied to
 */
async function checkEmailReplyStatus(
  worker: WorkerData,
  campaign: CampaignData
): Promise<string> {
  try {
    // Get the execution result which should contain the message ID
    const executionResult = safeJsonParse(worker.execution_result);
    if (!executionResult || !executionResult.message_id) {
      logger.warn(`No message ID found in execution result for worker: ${worker.id}`);
      return 'emailNoReply';
    }

    // Get IMAP settings for this identity
    const imapDetails = await prisma.emailIdenties.findFirst({
      where: {
        identity_id: worker.campaign_identity_id,
        key: "imap",
        status: true
      }
    });

    if (!imapDetails) {
      logger.warn(`No IMAP settings found for identity: ${worker.campaign_identity_id}`);
      return 'emailNoReply';
    }

    const url = `${config.api.linkedinUrl}check-email-reply/${worker.campaign_identity_id}`;
    const response = await makeApiRequest<ApiResponse>(url, 'POST', {
      message_id: executionResult.message_id,
      imapDetails: imapDetails.value
    });

    if (response.status === 'success') {
      return response.result || 'emailNoReply';
    } else {
      return 'emailNoReply';
    }
  } catch (error) {
    logger.error(`Error checking email reply: ${(error as Error).message}`);
    return 'emailNoReply';
  }
}

/**
 * Send a LinkedIn message to a lead
 */
async function sendLinkedinMessage(
  worker: WorkerData,
  leadProfile: LeadProfile,
  campaign: CampaignData
): Promise<Outcome> {
  try {
    if (!leadProfile.profile_url) {
      return {
        result: 'linkedin_message_failed',
        meta: { reason: 'Profile URL not found' }
      };
    }

    // Get message content from node
    const messageNode = await getNodeDetails(worker.execution_node);
    if (!messageNode) {
      return {
        result: 'linkedin_message_failed',
        meta: { reason: 'Message node details not found' }
      };
    }

    const url = `${config.api.linkedinUrl}linkedin-send-message/${worker.campaign_identity_id}`;
    const response = await makeApiRequest<ApiResponse>(url, 'POST', {
      profile_url: leadProfile.profile_url,
      messageDetails: messageNode.message
    });

    if (response.status === 'success') {
      // Record the message
      await prisma.inbox.create({
        data: {
                    identity_id : worker.campaign_identity_id,
          from: campaign.created_by,
          to: worker.lead_id,
          type: 'linkedin_message_sent',
          message: JSON.stringify(messageNode.message)
        },
      });

      return {
        result: 'linkedin_message_sent',
        meta: { visited_url: response.visited_url }
      };
    } else {
      return {
        result: 'linkedin_message_failed',
        meta: { reason: response.reason || 'unknown' }
      };
    }
  } catch (error) {
    logger.error(`Error sending LinkedIn message: ${(error as Error).message}`);
    return {
      result: 'linkedin_message_failed',
      meta: { error: (error as Error).message }
    };
  }
}

/**
 * Follow a lead on LinkedIn
 */
async function linkedinFollowLead(
  worker: WorkerData,
  leadProfile: LeadProfile,
  campaign: CampaignData
): Promise<Outcome> {
  try {
    if (!leadProfile.profile_url) {
      return {
        result: 'follow_failed',
        meta: { reason: 'Profile URL not found' }
      };
    }

    const url = `${config.api.linkedinUrl}linkedin-follow-lead/${worker.campaign_identity_id}`;
    const response = await makeApiRequest<ApiResponse>(url, 'POST', {
      profile_url: leadProfile.profile_url
    });

    if (response.status === 'success') {
      // Record the follow action
      await prisma.inbox.create({
        data: {
                    identity_id : worker.campaign_identity_id,
          from: campaign.created_by,
          to: worker.lead_id,
          type: 'linkedin_follow'
        },
      });

      return {
        result: 'linkedin_followed',
        meta: { visited_url: response.visited_url }
      };
    } else {
      return {
        result: 'follow_failed',
        meta: { reason: response.reason || 'unknown' }
      };
    }
  } catch (error) {
    logger.error(`Error following lead: ${(error as Error).message}`);
    return {
      result: 'follow_failed',
      meta: { error: (error as Error).message }
    };
  }
}
