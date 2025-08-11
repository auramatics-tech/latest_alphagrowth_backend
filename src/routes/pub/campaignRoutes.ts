import { Router } from 'express';
import {
  runAllCampaigns,
  runSpecificCampaign,
  handleStatusUpdate,
  getCampaignStatus,
  healthCheck
} from '../../controllers/campaignController';

const router = Router();

/**
 * @route   GET /api/campaigns/health
 * @desc    Health check for campaign service
 * @access  Public
 */
router.get('/health', healthCheck);

/**
 * @route   POST /api/campaigns/run-all
 * @desc    Run all active campaigns
 * @access  Private (should be protected in production)
 */
router.post('/run-all', runAllCampaigns);

/**
 * @route   POST /api/campaigns/:campaignId/run
 * @desc    Run a specific campaign
 * @access  Private (should be protected in production)
 */
router.post('/:campaignId/run', runSpecificCampaign);

/**
 * @route   GET /api/campaigns/:campaignId/status
 * @desc    Get campaign status and statistics
 * @access  Private (should be protected in production)
 */
router.get('/:campaignId/status', getCampaignStatus);

/**
 * @route   POST /api/campaigns/status-update
 * @desc    Handle status updates from LinkedIn scraper (callback endpoint)
 * @access  Public (callback from external service)
 */
router.post('/status-update', handleStatusUpdate);

export default router;
