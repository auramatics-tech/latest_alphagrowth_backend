import express from 'express';
import { LinkedinConnectionController } from '../../controllers/linkedinConnection.controller';
import validate from '../../middlewares/validate';
import { createLinkedInConnectionSchema } from '../../validations/linkedinConnection.validation';

const router = express.Router();
const linkedinConnectionController = new LinkedinConnectionController();

// Save LinkedIn credentials
router.post(
  '/save-credentials',
  validate(createLinkedInConnectionSchema),
  (req, res) => linkedinConnectionController.create(req, res)
);

router.post(
  '/verify',
  validate(createLinkedInConnectionSchema),
  (req, res) => linkedinConnectionController.verify(req, res)
);


// Get LinkedIn connections by identity ID
router.get(
  '/:identity_id',
  (req, res) => linkedinConnectionController.getByIdentityId(req, res)
);

// Sign out from LinkedIn
router.post(
  '/signout/:identity_id',
  (req, res) => linkedinConnectionController.signOut(req, res)
);

// Update connection status by request ID
router.post(
  '/update-connection-requests/:id',
  (req, res) => linkedinConnectionController.updateStatus(req, res)
);

// Get verification code by connection ID
router.get(
  '/get-verification-code/:connectionId',
  (req, res) => linkedinConnectionController.getVerificationCode(req, res)
);

// Simplified: Check connection status using only connection ID
router.get(
  '/check-connection-status/:connectionRequestId',
  (req, res) => linkedinConnectionController.checkConnectionStatus(req, res)
);

export default router;
