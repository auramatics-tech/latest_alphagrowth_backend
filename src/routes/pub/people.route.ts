import express from 'express';
import peopleController from '../../controllers/people.controller';
import { authenticateToken } from '../../middlewares/authMiddleware';

const router = express.Router();

// All people routes require authentication
router.post('/search-by-email', authenticateToken, peopleController.getPersonByEmail);
router.post('/profile-by-id', authenticateToken, peopleController.getPersonProfileByID);
router.post('/search-by-params', authenticateToken, peopleController.searchPersonProfileByParams);
router.post('/create-contact', authenticateToken, peopleController.createContact);
router.post('/search-people',   peopleController.searchPeoplesData);

export default router;
