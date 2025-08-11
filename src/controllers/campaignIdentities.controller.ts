import { Request, Response } from 'express';
import prisma from '../client';
import { Prisma, CampaignIdentities } from '@prisma/client';

export class CampaignIdentitiesController {
  // Attach identity to campaign
  async attachIdentity(req: Request, res: Response): Promise<void> {
    try {
      const { campaign_id, identity_id } = req.body;

      // Check if there's an active record
      const existingRecord = await prisma.campaignIdentities.findFirst({
        where: {
          campaign_id,
          identity_id,
          deleted_at: null
        }
      });

      if (existingRecord) {
        res.status(409).json({ error: 'Identity is already attached to this campaign' });
        return;
      }

      // Create new record
      const campaignIdentity = await prisma.campaignIdentities.create({
        data: {
          campaign_id,
          identity_id,
        },
        include: {
          campaign: true,
        },
      });

      res.status(201).json({
        message: 'Identity attached to campaign successfully',
        data: campaignIdentity,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          res.status(409).json({ error: 'Identity is already attached to this campaign' });
          return;
        }
        if (error.code === 'P2003') {
          res.status(400).json({ error: 'Invalid campaign_id or identity_id' });
          return;
        }
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  // Detach identity from campaign (soft delete)
  async detachIdentity(req: Request, res: Response): Promise<void> {
    try {
      const { campaign_id, identity_id } = req.body;

      // Find the active record first
      const existingRecord = await prisma.campaignIdentities.findFirst({
        where: {
          campaign_id,
          identity_id,
          deleted_at: null
        }
      });

      if (!existingRecord) {
        res.status(404).json({
          message: 'No active connection found between this identity and campaign'
        });
        return;
      }

      // Perform the soft delete
      await prisma.campaignIdentities.update({
        where: {
          id: existingRecord.id
        },
        data: {
          deleted_at: new Date(),
          updated_at: new Date()
        }
      });

      res.status(200).json({
        message: 'Identity detached from campaign successfully'
      });
    } catch (error) {
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  async setIdentityLimit(req: Request, res: Response): Promise<void> {
    try {
      const { campaign_id, identity_id, key, value, } = req.body;

      // Check if there's an active record
      if (!identity_id || !key || !value) {
        res.status(400).json({ error: 'fill alll required field' });
        return;
      }
      const existingRecord = await prisma.action_limits.findFirst({
        where: {
          key: key.trim(),
          identity_id
        }
      });
      console.log("existingRecord--", existingRecord);
      let result
      if (existingRecord) {
        result = await prisma.action_limits.update({
          where: {
            identity_id_key: {
              identity_id: existingRecord.identity_id,
              key: existingRecord.key.trim(),
            },
          },
          data: { value },
        });
      } else {
        result = await prisma.action_limits.create({
          data: {
            identity_id,
            key: key.trim(),
            value,
          },
        });
      }


      // Create new record
      // const limitIdentity = await prisma.action_limits.create({
      //   data: {
      //     key, value,
      //     identity_id,
      //   }
      // });

      res.status(201).json({
        message: 'Identity limit set successfully',
        data: result,
      });
    } catch (error) {
      console.log("error==========", error);

      res.status(500).json({ error: 'Internal server error' });
    }
  }
  async getIdentityLimits(req: Request, res: Response): Promise<void> {
    try {
      const { identity_id } = req.params;

      if (!identity_id) {
        res.status(400).json({ error: 'identity_id is required' });
        return;
      }

      const limits = await prisma.action_limits.findMany({
        where: {
          identity_id,
        },
      });

      res.status(200).json({
        message: 'Fetched identity limits successfully',
        data: limits,
      });
    } catch (error) {
      console.error("getIdentityLimits error:", error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  async getCampaignIdentity(req: Request, res: Response): Promise<void> {
    try {
      const { campaign_id } = req.params;
console.log("8b2f0b9b-5e3b-4a9c-b041-0db12c21d2a1----",campaign_id);

      if (!campaign_id) {
        res.status(400).json({ error: 'campaign_id is required' });
        return;
      }

      const data = await prisma.campaignIdentities.findMany({
        where: {
          campaign_id,
        },
      });

      res.status(200).json({
        message: 'Fetched identity   successfully',
        data
      });
    } catch (error) {
      console.error("getIdentityLimits error:", error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }


}
