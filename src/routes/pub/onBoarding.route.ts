import express from 'express';
import onBoardingController from '../../controllers/onBoarding.controller';
import { authenticateToken } from '../../middlewares/authMiddleware';
import validate from '../../middlewares/validate';
import icpValidationSchema from "../../validations/onBoarding.validation"
const router = express.Router();


// Public routes (no authentication required)
router.post('/check-email', onBoardingController.getuserByEmail);
router.post('/register', onBoardingController.registerUser);
router.post('/login', onBoardingController.loginUser);
router.post('/auth/google', onBoardingController.loginWithGoogle);
router.post('/auth/linkedin', onBoardingController.loginWithLinkedIn);

// Protected routes (authentication required)
router.post('/domain-detail', authenticateToken, onBoardingController.domainDetail);
router.post('/business-information', authenticateToken, onBoardingController.getBusinessInformation);
router.post('/update-business-information', authenticateToken, onBoardingController.updateBusinessInformation);

// ICP routes
router.post('/create-icp', authenticateToken, onBoardingController.createICP);
router.get('/icps', authenticateToken, onBoardingController.getAllICPs);
router.get('/icp-detail', authenticateToken, onBoardingController.getICPDetail);
router.post('/update-icp', authenticateToken, validate(icpValidationSchema), onBoardingController.updateICP);

// GTM routes
router.post('/create-gtm', authenticateToken, onBoardingController.createGTM);
router.post('/update-gtm', authenticateToken ,   onBoardingController.updateGTM);
router.get('/gtm-strategies', authenticateToken, onBoardingController.getAllGTM);
router.get('/gtm-detail', authenticateToken, onBoardingController.getGTMById);
router.post('/gtm-genrate-pin-point', authenticateToken, onBoardingController.generatepointandporposition);

export default router;
