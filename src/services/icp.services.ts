import logger from '../campaign/logger';
import prisma from '../client';

export interface ICPData {
  id?: string;
  businessId: string;
  title: string;
  name?: string;
  gender?: string;
  ageRange?: string;
  profile_pic_url?: string;
  jobTitle?: string;
  position?: string;
  location_city?: string;
  location_country?: string;

  personality_traits?: string;
  communication_preferences?: string;
  values_motivators?: string;
  hobbies?: string;
  influence_network?: string;

  goals_obj_responsibilities?: string;
  goals_obj_pain_points?: string;
  goals_obj_metric_affected?: string;
  goals_obj_tactical_problem?: string;
  goals_obj_root_cause?: string;
  goals_obj_business_impact?: string;
  goals_obj_dream_outcome?: string;
  goals_obj_social_media?: string;

  tech_stack_current?: string;
  tech_adoption_pattern?: string;
  integration_requirements?: string;
  digital_transformation_stage?: string;
  compliance_requirements?: string;

  company_size?: string;
  company_industries?: string;
  company_revenue_growth?: string;
  company_location_city?: string;
  company_location_country?: string;
  company_b2b_b2c?: string;
  company_targets?: string;
  company_growth_indicators?: string;
  company_competitive_position?: string;

  buying_process_complexity?: string;
  purchase_authority_level?: string;
  evaluation_criteria_primary?: string;
  evaluation_criteria_secondary?: string;
  vendor_selection_process?: string;
  risk_tolerance_profile?: string;
  reference_requirements?: string;
  buying_triggers?: string;

  seasonal_buying_patterns?: string;
  competitive_displacement_signals?: string;
  expansion_triggers?: string;
  urgency_accelerators?: string;

  lifetime_value_predictors?: string;
  upsell_expansion_potential?: string;
  referral_probability?: string;
  retention_risk_factors?: string;
  deal_size_influencers?: string;

  out_touchpoints?: string;
  out_message_resonance?: string;
  out_timing_optimization?: string;
  out_personalization_hooks?: string;
  out_social_proof_preferences?: string;
  out_alternatives?: string;
  out_risk_of_inaction?: string;
  out_value_proposition_alignment?: string;
  out_free_resource_strategy?: string;
  out_tone_optimization?: string;

  path_discovery_channels?: string;
  path_evaluation_process?: string;
  path_decision_timeline?: string;
  path_implementation_planning?: string;
  path_objection_patterns?: string;
  path_success_validation?: string;

  scoring_positive_indicators?: string;
  scoring_negative_signals?: string;
  scoring_intent_weights?: string;
  scoring_firmographic_multipliers?: string;
  scoring_timing_factors?: string;

  // Derived / legacy UI fields (preserved as requested)
  companyDetail?: string;
  location?: string;
  industry?: string;
  companySize?: string;
  goalsAndObjectives?: string;
  pathToPurchase?: string;
  preferredChannels?: string;
  decisionMakingRole?: string;
  painPoints?: string;
  imageUrl?: string;
  target_job_titles?: string;

  summary?: string;
  rolesResponsibilites?: string;
  outReach?: string;

  status?: boolean;
  retry?: boolean;
  createdAt?: string;
}



const createICP = async (data: ICPData) => {

         logger.info(data)
  return await prisma.iCP.create({
    data,
    include: {
      business: true,
      GTMStrategy: true,
    },
  });
};

const findICPsByBusinessId = async (businessId: string) => {
  return await prisma.iCP.findMany({
    where: { businessId },
    include: {
      business: true,
      GTMStrategy: true,
    },
    orderBy: {
      createdAt: 'desc',
    },
  });
};

const findICPById = async (id: string) => {
  return await prisma.iCP.findUnique({
    where: { id },
    include: {
      business: true,
      GTMStrategy: true,
    },
  });
};

const updateICP = async (id: string, data: Partial<ICPData>) => {
  return await prisma.iCP.update({
    where: { id },
    data,
    include: {
      business: true,
      GTMStrategy: true,
    },
  });
};

const deleteICP = async (id: string) => {
  return await prisma.iCP.delete({
    where: { id },
  });
};

const findICPsByUserId = async (userId: string) => {
  return await prisma.iCP.findMany({
    where: {
      business: {
        userId,
      },
    },
    include: {
      business: true,
      GTMStrategy: true,
    },
    orderBy: {
      createdAt: 'desc',
    },
  });
};

const ICPService = {
  createICP,
  findICPsByBusinessId,
  findICPById,
  updateICP,
  deleteICP,
  findICPsByUserId,
};

export default ICPService;
