import express from 'express';

import validate from '../../middlewares/validate';
import {
  identitiesValidation,
} from '../../validations';
import {
  identitiesController,
  onBoardingController,
} from '../../controllers';
import auth from '../../middlewares/auth';
import { authenticateToken } from '../../middlewares/authMiddleware';
import { listIcps } from '../../controllers/icp.controller';
import { addBusinessManual } from '../../controllers/business.controller';

const router = express.Router();



  router.post('/add', authenticateToken ,addBusinessManual);



export default router;
