import Joi from 'joi';

const getuserByEmail = {
  body: Joi.object().keys({
    email: Joi.string().required()
  })
};

const register = {
  body: Joi.object().keys({
    name: Joi.string().required(),
    email: Joi.string().required(),
    password : Joi.string().required()
  })
};




const icpValidationSchema = {
  body: Joi.object().keys({
    businessId: Joi.string().uuid().required(),
    title: Joi.string().required(),

    name: Joi.string().optional(),
    gender: Joi.string().optional(),
    ageRange: Joi.string().optional(),
    profile_pic_url: Joi.string().uri().optional(),
    jobTitle: Joi.string().optional(),
    position: Joi.string().optional(),
    location_city: Joi.string().optional(),
    location_country: Joi.string().optional(),

    personality_traits: Joi.string().optional(),
    communication_preferences: Joi.string().optional(),
    values_motivators: Joi.string().optional(),
    hobbies: Joi.string().optional(),
    influence_network: Joi.string().optional(),

    goals_obj_responsibilities: Joi.string().optional(),
    goals_obj_pain_points: Joi.string().optional(),
    goals_obj_metric_affected: Joi.string().optional(),
    goals_obj_tactical_problem: Joi.string().optional(),
    goals_obj_root_cause: Joi.string().optional(),
    goals_obj_business_impact: Joi.string().optional(),
    goals_obj_dream_outcome: Joi.string().optional(),
    goals_obj_social_media: Joi.string().optional(),

    tech_stack_current: Joi.string().optional(),
    tech_adoption_pattern: Joi.string().optional(),
    integration_requirements: Joi.string().optional(),
    digital_transformation_stage: Joi.string().optional(),
    compliance_requirements: Joi.string().optional(),

    company_size: Joi.string().optional(),
    company_industries: Joi.string().optional(),
    company_revenue_growth: Joi.string().optional(),
    company_location_city: Joi.string().optional(),
    company_location_country: Joi.string().optional(),
    company_b2b_b2c: Joi.string().optional(),
    company_targets: Joi.string().optional(),
    company_growth_indicators: Joi.string().optional(),
    company_competitive_position: Joi.string().optional(),

    buying_process_complexity: Joi.string().optional(),
    purchase_authority_level: Joi.string().optional(),
    evaluation_criteria_primary: Joi.string().optional(),
    evaluation_criteria_secondary: Joi.string().optional(),
    vendor_selection_process: Joi.string().optional(),
    risk_tolerance_profile: Joi.string().optional(),
    reference_requirements: Joi.string().optional(),
    buying_triggers: Joi.string().optional(),
    seasonal_buying_patterns: Joi.string().optional(),
    competitive_displacement_signals: Joi.string().optional(),
    expansion_triggers: Joi.string().optional(),
    urgency_accelerators: Joi.string().optional(),

    lifetime_value_predictors: Joi.string().optional(),
    upsell_expansion_potential: Joi.string().optional(),
    referral_probability: Joi.string().optional(),
    retention_risk_factors: Joi.string().optional(),
    deal_size_influencers: Joi.string().optional(),

    out_touchpoints: Joi.string().optional(),
    out_message_resonance: Joi.string().optional(),
    out_timing_optimization: Joi.string().optional(),
    out_personalization_hooks: Joi.string().optional(),
    out_social_proof_preferences: Joi.string().optional(),
    out_alternatives: Joi.string().optional(),
    out_risk_of_inaction: Joi.string().optional(),
    out_value_proposition_alignment: Joi.string().optional(),
    out_free_resource_strategy: Joi.string().optional(),
    out_tone_optimization: Joi.string().optional(),

    path_discovery_channels: Joi.string().optional(),
    path_evaluation_process: Joi.string().optional(),
    path_decision_timeline: Joi.string().optional(),
    path_implementation_planning: Joi.string().optional(),
    path_objection_patterns: Joi.string().optional(),
    path_success_validation: Joi.string().optional(),

    scoring_positive_indicators: Joi.string().optional(),
    scoring_negative_signals: Joi.string().optional(),
    scoring_intent_weights: Joi.string().optional(),
    scoring_firmographic_multipliers: Joi.string().optional(),
    scoring_timing_factors: Joi.string().optional(),

    // UI/legacy fields
    companyDetail: Joi.string().optional(),
    location: Joi.string().optional(),
    industry: Joi.string().optional(),
    companySize: Joi.string().optional(),
    goalsAndObjectives: Joi.string().optional(),
    pathToPurchase: Joi.string().optional(),
    preferredChannels: Joi.string().optional(),
    decisionMakingRole: Joi.string().optional(),
    painPoints: Joi.string().optional(),
    imageUrl: Joi.string().optional(),

    summary: Joi.string().optional(),
    rolesResponsibilites: Joi.string().optional(),
    outReach: Joi.string().optional(),

  })
};

export default {
  getuserByEmail,
  register,
  icpValidationSchema
};
