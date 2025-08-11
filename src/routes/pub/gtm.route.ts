import express from 'express';


import { authenticateToken } from '../../middlewares/authMiddleware';

import { listGtm, listGtmById } from '../../controllers/gtm.controller';

const router = express.Router();



  router.get('/list', authenticateToken , listGtm);

  router.get('/list/:gtm_id', authenticateToken , listGtmById);


export default router;
