import { Router } from 'express';


import validate from '../../middlewares/validate';
import {
  attachIdentitySchema,
  detachIdentitySchema,
  limitIdentitySchema,
} from '../../validations/campaignIdentities.validation';
import { CampaignLeadsController } from '../../controllers/campaignLeads.Controller';

const router = Router();
const campaignLeadsController = new CampaignLeadsController();

// Attach identity to campaign
router.post(
  '/attach',

  (req, res) => campaignLeadsController.attachLeads(req, res)
);
router.get(
  '/leads/:campaign_id',

  (req, res) => campaignLeadsController.getCampaignLeads(req, res)
);



export default router;
