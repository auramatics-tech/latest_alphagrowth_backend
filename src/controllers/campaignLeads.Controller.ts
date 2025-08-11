import { Request, Response } from 'express';
import prisma from '../client';
import { Prisma, CampaignIdentities } from '@prisma/client';
import { campaignLeadsList } from '../services/audience.service';

export class CampaignLeadsController {
  // Attach identity to campaign
  async attachLeads(req: Request, res: Response): Promise<void> {
    try {
      const { campaign_id, lead_ids } = req.body;

      if (!campaign_id || !Array.isArray(lead_ids) || lead_ids.length === 0) {
        res.status(400).json({ error: 'campaign_id and lead_ids[] are required' });
        return;
      }

      // Filter out duplicates (leads already attached to this campaign)
      const existingLeads = await prisma.campaignLeads.findMany({
        where: {
          campaign_id,
          lead_id: { in: lead_ids },
        },
        select: { lead_id: true },
      });

      const existingLeadIds = new Set(existingLeads.map((lead) => lead.lead_id));
      const newLeadIds = lead_ids.filter((id: string) => !existingLeadIds.has(id));

      if (newLeadIds.length === 0) {
        res.status(409).json({ error: 'All leads are already attached to this campaign' });
        return;
      }

      // Prepare bulk insert data
      const dataToCreate = newLeadIds.map((lead_id: string) => ({
        campaign_id,
        lead_id,
      }));

      const createdLeads = await prisma.campaignLeads.createMany({
        data: dataToCreate,
        skipDuplicates: true, // in case of race condition
      });

      res.status(201).json({
        message: 'Leads attached to campaign successfully',
        createdCount: createdLeads.count,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2003') {
          res.status(400).json({ error: 'Invalid campaign_id or lead_id(s)' });
          return;
        }
      }
      console.error(error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
// Inside the same CampaignLeadsController class
async getCampaignLeads(req: Request, res: Response): Promise<void> {
  try {
    const { campaign_id } = req.params;

    if (!campaign_id) {
      res.status(400).json({ error: 'campaign_id is required' });
      return;
    }

    let leads = await campaignLeadsList(campaign_id)

    // const leads = await prisma.campaignLeads.findMany({
    //   where: { campaign_id },
    //   include: {
    //     lead: true, // assuming relation is defined as `lead` in the CampaignLeads model
    //   },
    // });

    res.status(200).json({ leads });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
}


}
