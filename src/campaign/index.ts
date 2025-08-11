/**
 * Campaign Worker Engine
 * 
 * A production-grade implementation of the campaign worker system.
 * This module orchestrates the execution of campaign actions and manages the flow
 * of leads through campaign workflows.
 */

import { runAllCampaignWorkers, runCampaignWorker, getFlowTrail } from './workers';
import logger from './logger';
import config from './config';
import { CampaignData } from './types';

/**
 * Start the campaign worker engine
 */
export async function startCampaignWorker(): Promise<void> {
  try {
    logger.info('Starting campaign worker engine');
    await runAllCampaignWorkers();
    logger.info('Campaign worker engine completed');
  } catch (error) {
    logger.error(`Critical error in campaign worker engine: ${(error as Error).message}`);
    process.exit(1);
  }
}

/**
 * Run a specific campaign
 */
export async function runCampaign(campaignId: string): Promise<void> {
  try {
    logger.info(`Running campaign: ${campaignId}`);
    const campaignData = await getCampaignById(campaignId);
    
    if (!campaignData) {
      logger.error(`Campaign not found: ${campaignId}`);
      return;
    }
    
    await runCampaignWorker(campaignData);
    logger.info(`Campaign execution completed: ${campaignId}`);
  } catch (error) {
    logger.error(`Error running campaign ${campaignId}: ${(error as Error).message}`);
  }
}

/**
 * Get campaign flow trail for a specific lead
 */
export async function getCampaignFlowTrail(campaignId: string, leadId: string): Promise<any[]> {
  try {
    return await getFlowTrail(campaignId, leadId);
  } catch (error) {
    logger.error(`Error getting flow trail: ${(error as Error).message}`);
    return [];
  }
}

/**
 * Get campaign by ID
 */
async function getCampaignById(campaignId: string): Promise<CampaignData | null> {
  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient();
  
  try {
    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId }
    });
    
    if (!campaign) return null;
    
    // Convert to CampaignData interface
    return {
      id: campaign.id,
      name: campaign.name || '',
      status: campaign.status as CampaignData['status'],
      created_by: campaign.created_by || '',
      created_at: campaign.created_at,
      updated_at: campaign.updated_at
    };
  } catch (error) {
    logger.error(`Error fetching campaign ${campaignId}: ${(error as Error).message}`);
    return null;
  } finally {
    await prisma.$disconnect();
  }
}

// Allow direct execution from command line
if (require.main === module) {
  startCampaignWorker();
}

export default {
  startCampaignWorker,
  runCampaign,
  getCampaignFlowTrail,
  config
}; 