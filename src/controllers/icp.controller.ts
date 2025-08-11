import catchAsync from '../utils/catchAsync';
import LeadsService from '../services/leads.services';
import { ICPService } from '../services';
import axios from 'axios';
import IdentityService from "../services/identities.services"
import { CONNECTION_REQUEST_TYPE } from '../config/constants';
import { successHandler } from '../config/morgan';
import { BAD_REQUEST, RECORD_FETCHED_RESPONSE, SUCCESS_RESPONSE } from '../apiResponse';

export const listIcps = catchAsync(async (req, res) => {
  try {
    const { userId } = req.body;
    const result = await ICPService.findICPsByUserId(userId);

    RECORD_FETCHED_RESPONSE(res, "Record fetched ", result)
    return;
  } catch (error) {
    BAD_REQUEST(res)
  }
});

export const addIcp = catchAsync(async (req, res) => {
  try {
    const {
      businessId,
      userId,
      title,
      name,
      gender,
      profile_pic_url,
      ageRange,
      jobTitle,
      position,
      location_city,
      location_country,
      personality_traits,
      communication_preferences,
      values_motivators,
      hobbies,
      influence_network,
      goals_obj_responsibilities,
      goals_obj_pain_points,
      goals_obj_metric_affected,
      goals_obj_tactical_problem,
      goals_obj_root_cause,
      goals_obj_business_impact,
      goals_obj_dream_outcome,
      goals_obj_social_media,
      tech_stack_current,
      tech_adoption_pattern,
      integration_requirements,
      digital_transformation_stage,
      compliance_requirements,
      company_size,
      company_industries,
      company_revenue_growth,
      company_location_city,
      company_location_country,
      company_b2b_b2c,
      company_targets,
      company_growth_indicators,
      company_competitive_position,
      buying_process_complexity,
      purchase_authority_level,
      evaluation_criteria_primary,
      evaluation_criteria_secondary,
      vendor_selection_process,
      risk_tolerance_profile,
      reference_requirements,
      buying_triggers,
      seasonal_buying_patterns,
      competitive_displacement_signals,
      expansion_triggers,
      urgency_accelerators,
      lifetime_value_predictors,
      upsell_expansion_potential,
      referral_probability,
      retention_risk_factors,
      deal_size_influencers,
      out_touchpoints,
      out_message_resonance,
      out_timing_optimization,
      out_personalization_hooks,
      out_social_proof_preferences,
      out_alternatives,
      out_risk_of_inaction,
      out_value_proposition_alignment,
      out_free_resource_strategy,
      out_tone_optimization,
      path_discovery_channels,
      path_evaluation_process,
      path_decision_timeline,
      path_implementation_planning,
      path_success_validation,
      path_objection_patterns,
      scoring_positive_indicators,
      scoring_negative_signals,
      scoring_intent_weights,
      scoring_firmographic_multipliers,

      imageUrl,

      summary,
      rolesResponsibilites,

    } = req.body;

    const icp = await ICPService.createICP({
      businessId,

      title,
      name,
      gender,
      profile_pic_url,
      ageRange,
      jobTitle,
      position,
      location_city,
      location_country,
      personality_traits,
      communication_preferences,
      values_motivators,
      hobbies,
      influence_network,
      goals_obj_responsibilities,
      goals_obj_pain_points,
      goals_obj_metric_affected,
      goals_obj_tactical_problem,
      goals_obj_root_cause,
      goals_obj_business_impact,
      goals_obj_dream_outcome,
      goals_obj_social_media,
      tech_stack_current,
      tech_adoption_pattern,
      integration_requirements,
      digital_transformation_stage,
      compliance_requirements,
      company_size,
      company_industries,
      company_revenue_growth,
      company_location_city,
      company_location_country,
      company_b2b_b2c,
      company_targets,
      company_growth_indicators,
      company_competitive_position,
      buying_process_complexity,
      purchase_authority_level,
      evaluation_criteria_primary,
      evaluation_criteria_secondary,
      vendor_selection_process,
      risk_tolerance_profile,
      reference_requirements,
      buying_triggers,
      seasonal_buying_patterns,
      competitive_displacement_signals,
      expansion_triggers,
      urgency_accelerators,
      lifetime_value_predictors,
      upsell_expansion_potential,
      referral_probability,
      retention_risk_factors,
      deal_size_influencers,
      out_touchpoints,
      out_message_resonance,
      out_timing_optimization,
      out_personalization_hooks,
      out_social_proof_preferences,
      out_alternatives,
      out_risk_of_inaction,
      out_value_proposition_alignment,
      out_free_resource_strategy,
      out_tone_optimization,
      path_discovery_channels,
      path_evaluation_process,
      path_decision_timeline,
      path_implementation_planning,
      path_success_validation,
      path_objection_patterns,
      scoring_positive_indicators,
      scoring_negative_signals,
      scoring_intent_weights,
      scoring_firmographic_multipliers,
      imageUrl,
      summary,
      rolesResponsibilites,
    });


    SUCCESS_RESPONSE(res, "Icp created successfully", icp)
    return;
  } catch (error) {
    BAD_REQUEST(res)
  }
});

