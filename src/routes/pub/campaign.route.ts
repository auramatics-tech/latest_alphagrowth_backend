import express from 'express';

import validate from '../../middlewares/validate';
import {
  campaignsValidation,
  campaignNodeValidation,
} from '../../validations';
import {
  CampaignsController,
  CampaignNodeController,
} from '../../controllers';
// import auth from '../../middlewares/auth'; // Uncomment if authentication is needed

const router = express.Router();
import {
  runAllCampaigns,
  runSpecificCampaign,
  handleStatusUpdate,
  getCampaignStatus,
  healthCheck,
  handleInboxUpdate,
  handleEmailStatus,
  handleReplyMessage,
  getCampaignDetail
} from '../../controllers/campaignController';
import { authenticateToken } from '../../middlewares/authMiddleware';

router.post('/',authenticateToken, validate(campaignsValidation.createCampaign), CampaignsController.createCampaign);
router.get('/',authenticateToken , CampaignsController.listCampaigns);
router.post('/save-flow', CampaignsController.saveCampaignFlow);
router.get('/get-flow/:campaignId',authenticateToken, CampaignsController.getCampaignFlow);
router.post('/:id/status', CampaignsController.changeCampaignStatus);
router.delete('/:id', CampaignsController.deleteCampaign);
router.post('/save-schedule', CampaignsController.saveCampaignSchedule);
router.post('/get_flow_by_ai', CampaignsController.generateCampaignFlowByAi);
router.delete('/delete_node/:node_id',authenticateToken,  CampaignsController.deleteNode);
router.put('/update_node/:node_id',authenticateToken,  validate(campaignsValidation.updateNode),  CampaignsController.updateNode);
router.put('/replace_node/:node_id',authenticateToken,  validate(campaignsValidation.replaceNode),  CampaignsController.replaceNode);
router.post('/duplicate_node/:node_id',     CampaignsController.makeDuplicateNode);

//
router.post('/save-leads', CampaignsController.saveCampaignLeads);
router.get('/:campaignId/leads', CampaignsController.listCampaignLeads);
router.delete('/:campaignId/leads/:leadId', CampaignsController.removeLeadFromCampaign);
router.delete('/:campaignId/audiences/:audienceId', CampaignsController.removeAudienceFromCampaign);

// Campaign Node Message Routes
router.post('/nodes/message', validate(campaignNodeValidation.updateCampaignNodeMessage), CampaignNodeController.updateCampaignNodeMessage);
router.get('/nodes', validate(campaignNodeValidation.listCampaignNodes), CampaignNodeController.listCampaignNodes);
router.get('/nodes/message/:id', validate(campaignNodeValidation.getCampaignNodeMessageById), CampaignNodeController.getCampaignNodeMessageById);

router.get('/health', healthCheck);

router.post('/run-all', runAllCampaigns);

router.post('/:campaignId/run', runSpecificCampaign);

router.get('/:campaignId/status', getCampaignStatus);

router.get('/:campaignId/detail', getCampaignDetail);

router.post('/status-update', handleStatusUpdate);
router.post('/reply-message', handleReplyMessage);
router.get('/update-email-open/:campaignId/:leadId/:workerId', handleEmailStatus);


router.post('/update-inbox', handleInboxUpdate);

export default router;
