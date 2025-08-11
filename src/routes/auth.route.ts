import express from 'express';
import validate from '../middlewares/validate';
import { authValidation } from '../validations';
import { authController } from '../controllers';
import auth from '../middlewares/auth';

const router = express.Router();

router.route('/login-user').post(validate(authValidation.loginUser), authController.loginUser);

export default router; 