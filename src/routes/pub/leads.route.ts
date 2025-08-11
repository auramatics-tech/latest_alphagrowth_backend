import express from 'express';

import {
  leadsController,
} from '../../controllers';

import { authenticateToken } from '../../middlewares/authMiddleware';

const router = express.Router();

router.get('/', leadsController.listLeads);
router.get('/detail/:leadId',authenticateToken, leadsController.getLeadDetail);
router.get('/inbox-lead',authenticateToken, leadsController.inboxListLeads);
router.post('/generate-dummy', leadsController.createDummyLeads); // <-- This endpoint will generate leads
router.post('/import-lead-scrapper', leadsController.getLeadFromScrapper);
router.post('/add-leads',authenticateToken,  leadsController.addLeads);
export default router;
