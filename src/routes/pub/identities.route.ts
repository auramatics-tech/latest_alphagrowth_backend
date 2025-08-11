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

const router = express.Router();

router
  .route('/create-identity')
  .post(
    // auth('JWT'),
    validate(identitiesValidation.createIdentity),
    identitiesController.createIdentity
  );
    router.post('/create',authenticateToken,    validate(identitiesValidation.addIdentity), identitiesController.addIdentity);
  router.get('/list',authenticateToken, identitiesController.listIdentities);
  router.delete('/:id', identitiesController.softDeleteIdentity);

  router.get('/auth', identitiesController.goToGoogle);

    router.post('/oauth2callback', identitiesController.authenticateTokenallBack);
        router.post('/send_mail', identitiesController.sendMailApi);

export default router;
