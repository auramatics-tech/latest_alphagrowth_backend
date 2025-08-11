import express from 'express';

import {
  leadsController,
} from '../../controllers';
import {inboxController} from "../../controllers"
import { authenticateToken } from '../../middlewares/authMiddleware';

const router = express.Router();


router.get('/of_lead/:leadId', inboxController.listInboxOfLead);

router.post('/send_message/:leadId',authenticateToken, inboxController.sendMessageToLead);

export default router;
