import express from 'express';

import validate from '../../middlewares/validate';
import {
  campaignsValidation,
} from '../../validations';
import auth from '../../middlewares/auth';
import validateRequest from '../../middlewares/expressValidation';
import { authenticateToken } from '../../middlewares/authMiddleware';
import { createAudience, listAudience } from '../../controllers/audience.controller';
import { body, validationResult } from 'express-validator';
const router = express.Router();
router.post('/add',
  [body('audience_name').notEmpty().withMessage('Audience name  is required') ],
  validateRequest, authenticateToken, createAudience);

router.get('/list', authenticateToken, listAudience);

export default router;
