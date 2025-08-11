import { Router } from 'express';
import { CampaignIdentitiesController } from '../../controllers/campaignIdentities.controller';
import validate from '../../middlewares/validate';
import {
  attachIdentitySchema,
  detachIdentitySchema,
  limitIdentitySchema,
} from '../../validations/campaignIdentities.validation';

const router = Router();
const campaignIdentitiesController = new CampaignIdentitiesController();

// Attach identity to campaign
router.post(
  '/attach',
  validate(attachIdentitySchema),
  (req, res) => campaignIdentitiesController.attachIdentity(req, res)
);

router.post(
  '/set_limit',
  validate(limitIdentitySchema),
  (req, res) => campaignIdentitiesController.setIdentityLimit(req, res)
);
// Detach identity from campaign
router.post(
  '/detach',
  validate(detachIdentitySchema),
  (req, res) => campaignIdentitiesController.detachIdentity(req, res)
);

router.get(
  '/identity_detail/:identity_id',

  (req, res) => campaignIdentitiesController.getIdentityLimits(req, res)
);

router.get(
  '/list/:campaign_id',

  (req, res) => campaignIdentitiesController.getCampaignIdentity(req, res)
);

export default router;
