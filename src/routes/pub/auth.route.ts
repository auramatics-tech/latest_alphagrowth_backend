import express from 'express';

import validate from '../../middlewares/validate';
import { authValidation } from '../../validations';
import { authController } from '../../controllers';
import auth from '../../middlewares/auth';
import { authenticateToken } from '../../middlewares/authMiddleware';

const router = express.Router();

router.route('/login-user').post(validate(authValidation.loginUser), authController.loginUser);

router.get('/my-profile', authenticateToken, authController.getMyProfile);

export default router;
