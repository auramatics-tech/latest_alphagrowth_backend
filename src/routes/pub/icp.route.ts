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
import { addIcp, listIcps } from '../../controllers/icp.controller';
import { body, validationResult } from 'express-validator';
import { Request, Response } from 'express';
import validateRequest from '../../middlewares/expressValidation';
const router = express.Router();
const icpValidationRules = [
  body('businessId').notEmpty().withMessage('businessId is required'),

  body('title').notEmpty().withMessage('title is required'),
  body('name').notEmpty().withMessage('name is required'),
  body('gender').notEmpty().withMessage('gender is required'),
  body('profile_pic_url').isURL().withMessage('profile_pic_url must be a valid URL'),
  body('ageRange').notEmpty().withMessage('ageRange is required'),

  body('jobTitle').notEmpty().withMessage('jobTitle is required'),
  body('position').notEmpty().withMessage('position is required'),
  body('location_city').notEmpty().withMessage('location_city is required'),
  body('location_country').notEmpty().withMessage('location_country is required'),

  body('personality_traits').notEmpty().withMessage('personality_traits is required'),
  body('communication_preferences').notEmpty().withMessage('communication_preferences is required'),
  body('values_motivators').notEmpty().withMessage('values_motivators is required'),
  body('hobbies').notEmpty().withMessage('hobbies is required'),
  body('influence_network').notEmpty().withMessage('influence_network is required'),

  body('goals_obj_responsibilities').notEmpty().withMessage('goals_obj_responsibilities is required'),
  body('goals_obj_pain_points').notEmpty().withMessage('goals_obj_pain_points is required'),
  body('goals_obj_metric_affected').notEmpty().withMessage('goals_obj_metric_affected is required'),
  body('goals_obj_tactical_problem').notEmpty().withMessage('goals_obj_tactical_problem is required'),
  body('goals_obj_root_cause').notEmpty().withMessage('goals_obj_root_cause is required'),
  body('goals_obj_business_impact').notEmpty().withMessage('goals_obj_business_impact is required'),
  body('goals_obj_dream_outcome').notEmpty().withMessage('goals_obj_dream_outcome is required'),
  body('goals_obj_social_media').notEmpty().withMessage('goals_obj_social_media is required'),

  body('tech_stack_current').notEmpty().withMessage('tech_stack_current is required'),
  body('tech_adoption_pattern').notEmpty().withMessage('tech_adoption_pattern is required'),
  body('integration_requirements').notEmpty().withMessage('integration_requirements is required'),
  body('digital_transformation_stage').notEmpty().withMessage('digital_transformation_stage is required'),
  body('compliance_requirements').notEmpty().withMessage('compliance_requirements is required'),

  body('company_size').notEmpty().withMessage('company_size is required'),
  body('company_industries').notEmpty().withMessage('company_industries is required'),
  body('company_revenue_growth').notEmpty().withMessage('company_revenue_growth is required'),
  body('company_location_city').notEmpty().withMessage('company_location_city is required'),
  body('company_location_country').notEmpty().withMessage('company_location_country is required'),
  body('company_b2b_b2c').notEmpty().withMessage('company_b2b_b2c is required'),
  body('company_targets').notEmpty().withMessage('company_targets is required'),
  body('company_growth_indicators').notEmpty().withMessage('company_growth_indicators is required'),
  body('company_competitive_position').notEmpty().withMessage('company_competitive_position is required'),

  body('buying_process_complexity').notEmpty().withMessage('buying_process_complexity is required'),
  body('purchase_authority_level').notEmpty().withMessage('purchase_authority_level is required'),
  body('evaluation_criteria_primary').notEmpty().withMessage('evaluation_criteria_primary is required'),
  body('evaluation_criteria_secondary').notEmpty().withMessage('evaluation_criteria_secondary is required'),
  body('vendor_selection_process').notEmpty().withMessage('vendor_selection_process is required'),
  body('risk_tolerance_profile').notEmpty().withMessage('risk_tolerance_profile is required'),
  body('reference_requirements').notEmpty().withMessage('reference_requirements is required'),
  body('buying_triggers').notEmpty().withMessage('buying_triggers is required'),
  body('seasonal_buying_patterns').notEmpty().withMessage('seasonal_buying_patterns is required'),
  body('competitive_displacement_signals').notEmpty().withMessage('competitive_displacement_signals is required'),
  body('expansion_triggers').notEmpty().withMessage('expansion_triggers is required'),
  body('urgency_accelerators').notEmpty().withMessage('urgency_accelerators is required'),
  body('lifetime_value_predictors').notEmpty().withMessage('lifetime_value_predictors is required'),
  body('upsell_expansion_potential').notEmpty().withMessage('upsell_expansion_potential is required'),
  body('referral_probability').notEmpty().withMessage('referral_probability is required'),
  body('retention_risk_factors').notEmpty().withMessage('retention_risk_factors is required'),
  body('deal_size_influencers').notEmpty().withMessage('deal_size_influencers is required'),

  body('out_touchpoints').notEmpty().withMessage('out_touchpoints is required'),
  body('out_message_resonance').notEmpty().withMessage('out_message_resonance is required'),
  body('out_timing_optimization').notEmpty().withMessage('out_timing_optimization is required'),
  body('out_personalization_hooks').notEmpty().withMessage('out_personalization_hooks is required'),
  body('out_social_proof_preferences').notEmpty().withMessage('out_social_proof_preferences is required'),
  body('out_alternatives').notEmpty().withMessage('out_alternatives is required'),
  body('out_risk_of_inaction').notEmpty().withMessage('out_risk_of_inaction is required'),
  body('out_value_proposition_alignment').notEmpty().withMessage('out_value_proposition_alignment is required'),
  body('out_free_resource_strategy').notEmpty().withMessage('out_free_resource_strategy is required'),
  body('out_tone_optimization').notEmpty().withMessage('out_tone_optimization is required'),

  body('path_discovery_channels').notEmpty().withMessage('path_discovery_channels is required'),
  body('path_evaluation_process').notEmpty().withMessage('path_evaluation_process is required'),
  body('path_decision_timeline').notEmpty().withMessage('path_decision_timeline is required'),
  body('path_implementation_planning').notEmpty().withMessage('path_implementation_planning is required'),
  body('path_success_validation').notEmpty().withMessage('path_success_validation is required'),
  body('path_objection_patterns').notEmpty().withMessage('path_objection_patterns is required'),

  body('scoring_positive_indicators').notEmpty().withMessage('scoring_positive_indicators is required'),
  body('scoring_negative_signals').notEmpty().withMessage('scoring_negative_signals is required'),
  body('scoring_intent_weights').notEmpty().withMessage('scoring_intent_weights is required'),
  body('scoring_firmographic_multipliers').notEmpty().withMessage('scoring_firmographic_multipliers is required'),

  body('imageUrl').optional().isURL().withMessage('imageUrl must be a valid URL')

];


router.get('/list', authenticateToken, listIcps);
router.post('/add',
  icpValidationRules, validateRequest, authenticateToken, addIcp);



export default router;
