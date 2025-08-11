import axios from 'axios';
import logger from '../config/logger';

interface OpenAIResponse {
  choices: Array<{
    message: {
      content: string;
    };
  }>;
}

const askAIWithPrompt = async (prompt: string): Promise<string | null> => {
  try {
    const apiKey = `${process.env.OPENAI_API_KEY}`;
    if (!apiKey) {
      logger.error('OpenAI API key not found in environment variables');
      return null;
    }

    const response = await axios.post<OpenAIResponse>(
      'https://api.openai.com/v1/chat/completions',
      {
        model: 'gpt-3.5-turbo',
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
        max_tokens: 1000,
        temperature: 0.7,
      },
      {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
      }
    );

    if (response.data.choices && response.data.choices.length > 0) {

      return response.data.choices[0].message.content.trim();
    }

    return null;
  } catch (error) {
    logger.error('OpenAI API Error:', error);
    return null;
  }
};

const generateBusinessSummary = async (domainContent: string): Promise<string | null> => {
  const prompt = `
    Based on the following website content, provide a comprehensive business summary including:
    1. What the company does
    2. Their main products/services
    3. Target market
    4. Value proposition

    Website content:
    ${domainContent}

    Please provide a structured summary in JSON format with keys: summary, products, targetMarket, valueProposition.
  `;

  return await askAIWithPrompt(prompt);
};

const generateICPDetails = async (business: any, icpTitle: string, partOnePrompt: string): Promise<string | null> => {

  const productService = business.keyProductsOrServices.map((p: { name: string }) => p.name).join(', ');


  const bprompt = `${partOnePrompt}

          Based on the company profile above, generate one distinct Ideal Customer Profile (ICP) suggestions. For ICP, provide the following information in a structured format. Be specific and provide realistic examples where possible.
          **Output Format (Provide exactly 1 ICPs in this JSON array format):**
            [
            {
            "imageUrl":  "[**suggestion:** According to the persona gender random image url]",
            "persona_name": "[**persona name-suggestion pick any random name:** Sarah - the Startup Scaler]",
            "in_a_few_words_summary": "[A concise 2-3 sentence summary of this persona]",
            "role_and_responsibilities": {
              "target_job_titles": "[**job title-suggestion pick any random TItle :** CEO, Founder, Head of Growth]",
              "seniority_levels": "[**level-suggestion:** C-Level, VP, Director]",
              "relevant_departments": "[**department-suggestion:** Sales, Marketing, Operations]",
              "key_responsibilities_summary": "[Brief summary of what they are responsible for, suggestion, 'Driving overall company growth, building sales teams, securing funding.']"
            },
            "company_information": {
              "industries": [
                "List 1-3 primary industries this persona is typically in"
              ],
              "company_size": "[**suggestion:**  50-200 employees]",
              "locations": "[**suggestion:** specific cities/regions if more relevant based on persona]",
              "company_type": "[**suggestion:** B2B SaaS, Tech Startup, Digital Marketing Agency]"
            },
            "goals_and_challenges": {
              "primary_goals": [
                "[**key professional goals-suggestion**: Rapidly scale customer acquisition, Improve lead conversion rates, Build a strong brand presence]"
              ],
              "common_pain_points": [
                "[**common challenges they face-suggestion**: Limited budget for marketing, Struggling to find qualified leads, Lacking time for manual outreach]"
              ],
              "metrics_they_care_about": [
                "[**key metrics-suggestion**: Customer Acquisition Cost (CAC), Monthly Recurring Revenue (MRR), Lead-to-Opportunity Conversion Rate]"
              ]
            },
            "outreach_context": {
              "preferred_communication_channels": [
                "**Channel-Suggest any of random channel:** Email, LinkedIn"
              ],
              "tools_they_might_use": [
                "**Tools-suggestion:** HubSpot CRM, Mailchimp, Spreadsheets"
              ],
              "suggested_tone_of_voice": [
                "**tone-suggestion:** Direct and value-driven, Empathetic and solution-oriented"
              ]
            }
          }
        ]
          `;

  const prompt = `${partOnePrompt}

          TASK:
Generate a hyper-precise ICP persona using 2025's advanced revenue optimization methodologies, incorporating predictive scoring, intent data analysis, behavioral psychology, and technographic intelligence 111328 and give me text without bracket" .
OUTPUT STRUCTURE:
@start
@setNo = 1
CORE PERSONA INTELLIGENCE:
@name = [Realistic name reflecting industry demographics and regional business culture];
@gender = [Statistically likely gender based on 2025 industry leadership data and regional patterns];
@age = [Age range correlating with decision-making authority and budget influence in industry];
@profile_pic_url = [Professional headshot URL(Avatar URL) matching demographic and industry context of ICP];
@position = [Exact job title with highest conversion probability and deal size correlation];
@summary = [A concise 2-3 sentence summary of this persona];
@location_city = [Primary business hub with highest target company concentration];
@location_country = [Market with optimal regulatory environment and buying power indicators];
PSYCHOGRAPHIC & BEHAVIORAL PROFILE:
@personality_traits = [Decision-making style, risk tolerance, innovation adoption pattern based on industry psychology];
@communication_preferences = [Preferred interaction style: data-driven/relationship-focused/efficiency-oriented];
@values_motivators = [Core professional drivers that influence purchasing decisions and vendor selection];
@hobbies = [Professional networking activities and interests that reflect industry culture and relationship-building opportunities];
@influence_network = [Professional associations, industry groups, and peer networks this ICP participates in];
REVENUE-FOCUSED RESPONSIBILITIES:
@goals_obj_responsibilities = [Core duties with direct P&L impact, budget authority scope, and strategic initiative ownership];
@goals_obj_pain_points = [Urgent challenges with quantified business impact, emphasizing time-sensitive problems your solution addresses];
@goals_obj_metric_affected = [Primary KPI this ICP owns with typical performance benchmarks and improvement targets];
@goals_obj_tactical_problem = [Most pressing operational challenge causing measurable friction or opportunity loss];
@goals_obj_root_cause = [Underlying systemic issue requiring strategic solution rather than tactical fixes];
@goals_obj_business_impact = [Quantified consequences of unsolved problems including revenue risk, compliance exposure, and competitive disadvantage];
@goals_obj_dream_outcome = [Ideal future state with specific success metrics and timeline expectations];
@goals_obj_social_media = [Professional platforms for industry insights, thought leadership, and vendor research];
TECHNOGRAPHIC INTELLIGENCE:
@tech_stack_current = [Existing technology platforms indicating integration readiness and digital maturity level];
@tech_adoption_pattern = [Innovation adoption profile: early adopter/mainstream/conservative with implementation timeline preferences];
@integration_requirements = [Critical systems requiring seamless connectivity and data flow];
@digital_transformation_stage = [Current digitization level and planned technology investments];
@compliance_requirements = [Industry-specific regulatory standards affecting technology selection and implementation];
COMPANY PROFILE & MARKET POSITION:
@company_size = [Employee range with highest product-market fit and deal size optimization];
@company_industries = Primary and secondary verticals with strongest conversion correlation;
@company_revenue_growth = [Annual revenue indicating budget availability and growth trajectory];
@company_location_city = [Geographic concentration of high-value prospects];
@company_location_country = [Primary market with regulatory alignment and business environment fit];
@company_b2b_b2c = [Business model with expansion revenue implications];
@company_targets = [End customer segments driving demand for your solution category];
@company_growth_indicators = [Recent funding, expansion signals, M&A activity indicating buying capacity];
@company_competitive_position = [Market standing affecting urgency and budget priorities];
BUYING BEHAVIOR & DECISION PROCESS:
@buying_process_complexity = [Decision-making structure: individual/committee/consensus with typical stakeholder count];
@purchase_authority_level = [Budget approval threshold and procurement process requirements];
@evaluation_criteria_primary = [Most important vendor selection factor with weighting];
@evaluation_criteria_secondary = [Secondary decision criteria and trade-off preferences];
@vendor_selection_process = [Typical evaluation timeline, RFP requirements, and approval stages];
@risk_tolerance_profile = [Comfort with new technology adoption and change management capacity];
@reference_requirements = [Social proof needs: case studies, testimonials, peer recommendations];
INTENT DATA & TIMING SIGNALS:
@buying_triggers = [Specific events creating immediate urgency for solution category];
@seasonal_buying_patterns = [Optimal outreach timing based on budget cycles and planning periods];
@competitive_displacement_signals = [Indicators of dissatisfaction with current solutions];
@expansion_triggers = [Events leading to increased usage or additional product adoption];
@urgency_accelerators = [Factors that compress typical decision-making timelines];
REVENUE OPTIMIZATION METRICS:
@lifetime_value_predictors = [Characteristics correlating with high CLV and low churn probability];
@upsell_expansion_potential = [Additional products/services typically purchased and expansion timeline];
@referral_probability = [Likelihood of generating qualified referrals with network reach assessment];
@retention_risk_factors = [Early warning signals of potential churn or account contraction];
@deal_size_influencers = [Factors that increase initial purchase value and contract terms];
OUTREACH STRATEGY OPTIMIZATION:
@out_touchpoints = [Most effective channels ranked by response rate and conversion probability];
@out_message_resonance = [Content themes and value propositions generating highest engagement];
@out_timing_optimization = [Optimal contact frequency and sequence timing for this persona];
@out_personalization_hooks = [Specific angles for customizing outreach based on role and industry];
@out_social_proof_preferences = [Types of credibility indicators most influential in decision-making];
@out_alternatives = [Primary competitive solutions with switching cost considerations];
@out_risk_of_inaction = [Compelling consequences of not addressing problems with quantified impact];
@out_value_proposition_alignment = [Key benefits most relevant to this ICP's success metrics];
@out_free_resource_strategy = [High-value offer most likely to generate qualified engagement];
@out_tone_optimization = [Communication approach balancing professionalism with relationship building];
CONVERSION PATH INTELLIGENCE:
@path_discovery_channels = [How this ICP typically researches vendor solutions with intent signal correlation];
@path_evaluation_process = [Buyer journey stages with content and engagement preferences];
@path_decision_timeline = [Typical sales cycle length with acceleration opportunities];
@path_implementation_planning = [Post-purchase success milestones and expansion opportunities];
@path_success_validation = [KPIs proving value delivery and renewal probability];
@path_objection_patterns = [Common hesitation points with recommended response strategies];

PREDICTIVE SCORING FRAMEWORK:
@scoring_positive_indicators = [Behaviors and characteristics increasing conversion probability];
@scoring_negative_signals = [Red flags indicating low conversion likelihood or high churn risk];
@scoring_intent_weights = [Relative importance of different engagement activities and research behaviors];
@scoring_firmographic_multipliers = [Company characteristics that amplify or reduce conversion probability];
@scoring_timing_factors = [Seasonal or cyclical elements affecting optimal engagement windows];
@end`

  return await askAIWithPrompt(prompt);
};

const generateGTMStrategy = async (businessInfo: string, icpInfo: string): Promise<string | null> => {
  const prompt = `
    Based on the business and ICP information provided, generate a comprehensive Go-To-Market strategy including:
    1. Main objectives
    2. Key customer pain points to address
    3. Core value proposition
    4. Recommended channels
    5. Timeline and milestones

    Business Info: ${businessInfo}
    ICP Info: ${icpInfo}

    Please return the output in **strict JSON** format with the following fields:
    {
      "main_objectives": [ "Objective 1", "Objective 2", ... ],
      "key_customer_pain_points": [ "Pain point 1", "Pain point 2", ... ],
      "core_value_proposition": "Summarize the core value proposition in 2-3 sentences.",
      "recommended_channels": [ "Channel 1", "Channel 2", ... ],
      "timeline_milestones": [
        { "month": "Month 1", "milestone": "Milestone description" },
        { "month": "Month 2", "milestone": "Milestone description" }
      ]
    }
  `;

  return await askAIWithPrompt(prompt);
};

const OpenAIService = {
  askAIWithPrompt,
  generateBusinessSummary,
  generateICPDetails,
  generateGTMStrategy,
};

export default OpenAIService;
