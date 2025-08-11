import catchAsync from '../utils/catchAsync';
import Password from '../utils/password';
import { UserService, BusinessService, ICPService, GTMService, OpenAIService, SocialMediaService, CampaignService } from '../services';
import DomainReaderUtils from '../utils/domainReader';
import httpStatus from 'http-status';
import ApiError from '../utils/ApiError';
import logger from '../config/logger';
import prisma from '../client';
import { log } from 'console';
import PerPlexityService from '../services/perplexity.service';
import { personaImages } from '../constants/imageAssets';


const getuserByEmail = catchAsync(async (req, res): Promise<any> => {
  const { email } = req.body;

  if (!email) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Email is required');
  }

  const user = await UserService.findCustomerByEmail(email);
  if (user) {
    res.status(200).json({ exists: true, user });
  } else {
    res.status(404).json({ exists: false });
  }
});

const registerUser = catchAsync(async (req, res): Promise<any> => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'All fields are required');
  }

  const existingUser = await UserService.findOne({
    where: { email: email },
  });

  if (existingUser) {
    throw new ApiError(httpStatus.CONFLICT, 'Email already in use');
  }

  const hashedPassword = await Password.encrypt(password);
  const newUser = await UserService.createUser({ name, email, password: hashedPassword });
  const token = UserService.generateToken(newUser.id);

  res.status(201).json({
    message: "User created successfully",
    user: newUser,
    token
  });
});

const loginUser = catchAsync(async (req, res): Promise<any> => {
  const { email, password } = req.body;

  if (!email || !password) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Email and password are required');
  }

  const user = await UserService.authenticateUser(email, password);
  if (!user) {
    throw new ApiError(httpStatus.UNAUTHORIZED, 'Invalid credentials');
  }

  const token = UserService.generateToken(user.id);
  res.status(200).json({
    message: "Login successful",
    token,
    user: { id: user.id, name: user.name, email: user.email }
  });
});

const loginWithGoogle = catchAsync(async (req, res): Promise<any> => {
  const { token } = req.body;

  if (!token) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Please provide Google Auth token to validate');
  }

  const response = await SocialMediaService.checkGoogleAuth(token);
  const { email, sub: google_id, name } = response.data;

  const user = await UserService.createUserWithGoogle({ email, google_id, name });
  const jwtToken = UserService.generateToken(user.id);

  res.status(200).json({
    message: "User created successfully",
    token: jwtToken,
    user: { id: user.id, name: user.name, email: user.email }
  });
});

const loginWithLinkedIn = catchAsync(async (req, res): Promise<any> => {
  const { token } = req.body;

  if (!token) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Please provide LinkedIn Auth token to validate');
  }

  const linkedInResponse = await SocialMediaService.checkLinkedInAuth(token);
  const { id: linkedin_id, localizedFirstName, localizedLastName } = linkedInResponse.profileResponse;
  const name = `${localizedFirstName} ${localizedLastName}`;
  const email = linkedInResponse.email;

  const user = await UserService.createUserWithLinkedIn({ email, linkedin_id, name });
  const jwtToken = UserService.generateToken(user.id);

  res.status(200).json({
    message: "User created successfully",
    token: jwtToken,
    user: { id: user.id, name: user.name, email: user.email }
  });
});

const bdomainDetail = catchAsync(async (req, res): Promise<any> => {
  const { domain, userId, businessType = "B2B", reCheck = false, newPrompt = '' } = req.body;
  let promptPart
  if (!domain || !userId) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Domain and userId are required');
  }

  // Get Business Info If Exists
  let business = await BusinessService.findBusinessByDomain(domain);

  let prompt;
  let domainFetchedContent = '';

  if (!newPrompt) {
    if (!reCheck) {
      const domainContent = await DomainReaderUtils.fetchRenderedContent(domain);

      domainFetchedContent = `${domainContent.metaKeywords ?? ''}
                              ${domainContent.metaDescription ?? ''}
                              ${domainContent.parsedText ?? ''}
                              `.trim();
    } else {
      domainFetchedContent = business?.summary || "";
    }

    // prompt = `
    //   Based on the following website content, analyze and provide:
    //   1. Company name
    //   2. Business summary (what they do)
    //   3. Industry
    //   4. Value proposition
    //   5. Key products/services (as array)

    //   Website content: ${domainFetchedContent}

    //   Please provide response in JSON format with keys: companyName, summary, industry, valueProposition, products
    // `;
    console.log("domainFetchedContent--", domainFetchedContent);

    promptPart = `ROLE: You are a B2B marketing strategist analyzing company websites to extract actionable business intelligence for targeted outreach campaigns.

INSTRUCTIONS: Analyze the website content below and extract key business information based on REQUIREMENTS mentioned below.

WEBSITE URL:  ${domain}`
    // ${domainFetchedContent}`;
    //     prompt = `
    // ${promptPart}

    // ### OUTPUT REQUIREMENTS:
    // Return analysis in this exact JSON structure:

    // {
    //   "industry": {
    //     "primary_sector": "Main industry classification (max 3 words)",
    //     "sub_industry": "Specific niche or specialization (max 4 words)",
    //     "market_category": "B2B/B2C/B2B2C/Marketplace",
    //     "industry_keywords": ["keyword1", "keyword2", "keyword3"]
    //   },
    //   "value_proposition": {
    //     "core_promise": "Primary value proposition (exactly 12-15 words)",
    //     "key_differentiators": ["differentiator1", "differentiator2", "differentiator3"],
    //     "customer_outcome": "Main result/benefit customers achieve",
    //     "competitive_advantage": "What makes them unique vs competitors"
    //   },
    //   "products_services": {
    //     "primary_offering": "Core product/service (max 8 words)",
    //     "secondary_offerings": ["offering1", "offering2", "offering3"],
    //     "delivery_model": "SaaS/Software/Service/Hardware/Platform/Consulting",
    //     "pricing_strategy": "Premium/Mid-tier/Budget/Freemium/Custom/Enterprise"
    //   },
    //   "target_market": {
    //     "company_size": "Enterprise/Mid-market/SMB/Startup/All-sizes",
    //     "decision_makers": ["role1", "role2", "role3"],
    //     "target_industries": ["industry1", "industry2", "industry3"],
    //     "geographic_focus": "Global/North America/Europe/Regional/Local"
    //   },
    //   "marketing_intelligence": {
    //     "pain_points_solved": ["pain1", "pain2", "pain3"],
    //     "roi_metrics_mentioned": ["metric1", "metric2"] or "None specified",
    //     "social_proof_indicators": "Strong/Moderate/Weak/None",
    //     "urgency_drivers": ["driver1", "driver2"] or "None identified"
    //   }
    // }

    // ANALYSIS RULES:
    // 1. Extract only factual information explicitly stated or clearly implied
    // 2. Use 'Not specified' if information is unclear or missing
    // 3. Prioritize language that indicates buyer intent and market positioning
    // 4. Keep responses concise and marketing-actionable
    // 5. Focus on B2B outreach relevance over general business description
    // `;

    prompt = `
 ${promptPart}  ### OUTPUT REQUIREMENTS:
Return analysis in this exact JSON structure:

{
  "industry": "Primary industry classification and specific niche (e.g., 'Enterprise SaaS - Customer Success Platform')",
  "core_value_proposition": {
    "description": "Comprehensive 2-3 sentence explanation of how they solve customer problems, their unique methodology, and measurable outcomes delivered. Include why customers choose them over competitors.",
    "key_differentiators": [
      "- Primary unique advantage vs alternatives",
      "- Secondary competitive edge",
      "- Third distinctive capability"
    ]
  },
  "products_services": [
    "- [Primary Offering] - Detailed description of core product/service including key features and specific benefits",
    "- [Secondary Offering] - Clear explanation of functionality and target users",
    "- [Additional Service] - Value proposition and use cases"
  ]
}

### ANALYSIS RULES:
- Extract only factual information explicitly stated or clearly implied
- Use 'Not specified' if information is unclear or missing
- Make core_value_proposition description rich and benefit-focused
- Format products_services as bullet points with detailed explanations
- Keep industry classification concise but specific
- Remove any technical jargon unless essential for accuracy
- Prioritize insights useful for personalized outreach campaigns`

  } else {
    console.log("yes");

    prompt = newPrompt;
  }

  const aiResponse = await PerPlexityService.askAIWithPrompt(prompt);

  if (!aiResponse) {
    throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, 'Failed to analyze domain content');
  }

  let parsedResponse: any;

  try {

    parsedResponse = extractJsonFromSummary(aiResponse);


    parsedResponse = JSON.parse(parsedResponse);

  } catch (error) {


    // If JSON parsing fails, create a basic response
    parsedResponse = {
      companyName: domain.replace(/^https?:\/\//, '').replace(/^www\./, ''),
      summary: aiResponse,
      industry: 'Technology',
      valueProposition: 'Innovative solutions',
      products: []
    };
  }

  console.log("parsedResponse---", parsedResponse);
  console.log("parsedResponse.summary", parsedResponse);

  //  const rawJsonSummery = extractJsonFromSummary(parsedResponse.summary);
  const parsed = parsedResponse;
  // Create or update business
  if (!business) {
    business = await BusinessService.createBusiness({
      userId,
      websiteUrl: domain,
      companyName: parsedResponse.companyName || domain,
      summary: JSON.stringify(parsedResponse),
      industry: parsedResponse.industry,
      valueProposition: parsedResponse.valueProposition,
      businessType: businessType as any
    });

    // Create products/services if provided
    if (parsedResponse.products && Array.isArray(parsedResponse.products)) {
      await BusinessService.createMultipleProductServices(business.id, parsedResponse.products);
    }
  } else {
    business = await BusinessService.updateBusiness(business.id, {
      companyName: parsedResponse.companyName || business.companyName,
      summary: JSON.stringify(parsedResponse),
      industry: parsedResponse.industry || business.industry,
      valueProposition: parsedResponse.valueProposition || business.valueProposition,
    });
  }
  console.log(parsedResponse);
  // const rawSummary = parsedResponse.summary.trim();

  // // Remove code fences (```json ... ```)
  // const cleanedSummary = rawSummary.replace(/```json\s*|\s*```/g, '');

  // // Now parse the cleaned JSON
  // const s = JSON.parse(cleanedSummary);


  console.log("parsed--", parsed);

  res.status(200).json({
    message: 'Domain analysis completed',
    business,
    aiResponse: { ...parsedResponse, summary: parsed, prompt: promptPart }
  });
});
const domainDetail = catchAsync(async (req, res): Promise<any> => {
  const { domain, userId, businessType = "B2B", reCheck = false, newPrompt = '' } = req.body;
  let promptPart
  if (!domain || !userId) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Domain and userId are required');
  }

  // Get Business Info If Exists
  let business = await BusinessService.findBusinessByDomain(domain, userId);

  let prompt;
  let domainFetchedContent = '';

  if (!newPrompt) {

    promptPart = `ROLE: You are a B2B marketing strategist analyzing company websites to extract actionable business intelligence for targeted outreach campaigns.

INSTRUCTIONS: Analyze the website content below and extract key business information based on REQUIREMENTS mentioned below.

WEBSITE URL:  ${domain}`



  } else {


    promptPart = newPrompt;
  }

  prompt = `
 ${promptPart} @start
@industry_list = {{1}}
@description = {{2}},
@cvp_key_diff_primary_unique_advantage_vs_alternatives = {{3.1}},
@cvp_key_diff_secondary_competitive_edge = {{3.2}},
@cvp_key_diff_third_distinctive_capability = {{3.3}},
@pro_ser_primary_offering = {{4}},
@pro_ser_secondary_offering = {{5}},
@pro_ser_additional_service = {{6}},
@end

REQUIREMENTS:
- Return ouput as above between @start and @end where
- Ensure that the output is in **clean, readable text format with no citation brackets or reference numbers** (e.g., avoid [1], [2], etc.).
- replace {{1}} with value should be comma seperated and based on Primary industry classification and specific niche (e.g., 'Enterprise SaaS - Customer Success Platform')
- replace {{2}} with value should be based on Comprehensive 2–3 sentence explanation of how they solve customer problems, their unique methodology, and measurable outcomes delivered. Include why customers choose them over competitors
- replace {{3.1}} with value should be based on  Key Differentiators of Primary unique advantage vs alternatives
- replace {{3.2}} with value should be based on  Key Differentiators of Secondary competitive edge
- replace {{3.3}} with value should be based on  Key Differentiators of Third distinctive capability
- replace {{4}} with value should be based on  Product and Services of Primary Offering - Detailed description of core product/service including key features and specific benefits.
- replace {{5}} with value should be based on  Product and Services of Secondary Offering - Clear explanation of functionality and target users.
- replace {{6}} with value should be based on  Product and Services of Additional Service - Value proposition and use cases.
- Use 'Not specified' if information is unclear or unavailable.
- Ensure the structure is followed precisely to allow programmatic use.`

  console.log("prompt------", prompt);

  const aiResponse = await PerPlexityService.askAIWithPrompt(prompt);

  if (!aiResponse) {
    throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, 'Failed to analyze domain content');
  }
  console.log("aiResponse---p", aiResponse);

  let parsedResponse: any;


  parsedResponse = parseAIResponse(aiResponse)



  const parsed = parsedResponse;

  console.log("parsedResponse---", parsedResponse.cvp_key_diff);


  const valueProposition = parsedResponse.cvp_key_diff.join('\n');
  console.log(valueProposition);

  if (!business) {
    business = await BusinessService.createBusiness({
      userId,
      websiteUrl: domain,
      companyName: parsedResponse.companyName || domain,
      summary: cleanBraces(parsedResponse.description),
      industry: parsedResponse.industry,
      valueProposition: valueProposition,
      businessType: businessType as any
    });

    //   // Create products/services if provided
    if (parsedResponse.pro_ser && Array.isArray(parsedResponse.pro_ser)) {

      console.log(" parsedResponse.pro_ser------ ", parsedResponse.pro_ser);


      await BusinessService.createMultipleProductServices(business.id, parsedResponse.pro_ser);
    }
  } else {
    if (parsedResponse.pro_ser && Array.isArray(parsedResponse.pro_ser)) {

      console.log(" parsedResponse.pro_ser------ ", parsedResponse.pro_ser);


      await BusinessService.createMultipleProductServices(business.id, parsedResponse.pro_ser);
    }
    business = await BusinessService.updateBusiness(business.id, {
      companyName: parsedResponse.companyName || business.companyName,
      summary: cleanBraces(parsedResponse.description),
      industry: parsedResponse.industry || business.industry,
      valueProposition: valueProposition || business.valueProposition,
    });


  }
  console.log("parsedResponse.pro_ser ----", parsedResponse.pro_ser);


  res.status(200).json({
    message: 'Domain analysis completed',
    business,
    aiResponse: { ...business, keyProductsOrServices: parsedResponse.pro_ser, prompt: promptPart }
  });
});
function cleanBraces(text: any) {
  return removeStart(text?.trim().replace(/^{{|}}$/g, ''));
}
function removeStart(input: any) {
  return input.replace(/^\*\*[^*]+\*\*:\s*/, '');
}
export function parseAIResponse(aiResponse: any): any {
  const lines = aiResponse.trim().split('\n');
  const output: any = {
    industry: '',
    description: '',
    cvp_key_diff: [],
    pro_ser: []
  };

  (lines as any[]).forEach((line: any) => {
    const trimmedLine = line.trim();

    if (trimmedLine.startsWith('@industry_list')) {
      const value = trimmedLine.split('=').slice(1).join('=').trim();
      output.industry = cleanBraces(value)
        .split(',')
        .map((item: any) => item.trim())
        .join(', ');
    }

    else if (trimmedLine.startsWith('@description')) {
      output.description = trimmedLine.split('=').slice(1).join('=').trim();
    }

    else if (/^@cvp_key_diff_/.test(trimmedLine)) {
      const value = trimmedLine.split('=').slice(1).join('=').trim();
      if (value) output.cvp_key_diff.push(cleanBraces(value));
    }

    else if (/^@pro_ser_/.test(trimmedLine)) {
      const value = trimmedLine.split('=').slice(1).join('=').trim();




      if (value) output.pro_ser.push(cleanBraces(value));
    }
  });

  return output;
}



function extractJsonFromSummary(summary: string): string {
  const match = summary.match(/```json\s*([\s\S]*?)\s*```/);
  console.log("match---", match);

  if (match && match[1]) {
    return match[1];
  }
  throw new Error("Valid JSON block not found in summary.");
}

const getBusinessInformation = catchAsync(async (req, res): Promise<any> => {
  const { userId, business_id } = req.body;

  if (!userId) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'User ID is required');
  }
  console.log("userId--", userId);
  const businesses = await BusinessService.findBusinessesByUserId(userId, business_id);

  res.status(200).json({
    message: 'Business information retrieved',
    businesses
  });
});


const updateBusinessInformation = catchAsync(async (req, res): Promise<any> => {
  const { business_id, ...updateData } = req.body;

  if (!business_id) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Business ID is required');
  }

  const business = await BusinessService.updateBusiness(business_id, updateData);

  res.status(200).json({
    message: 'Business information updated',
    business
  });
});

const bcreateICP = catchAsync(async (req, res): Promise<any> => {
  let partOnePrompt: string;
  const { businessId, title, ...icpData } = req.body;

  if (!businessId || !title) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Business ID and title are required');
  }

  // Get business info for AI generation
  const business: any = await BusinessService.findBusinessByDomain(req.body.domain || '');

  // Generate ICP details using AI
  const businessInfo = business ? `${business.summary} - ${business.valueProposition}` : '';

  const productService = business.keyProductsOrServices.map((p: { name: string }) => p.name).join(', ');
  // partOnePrompt = `You are an expert B2B marketing and sales strategist AI assistant. Your task is to generate one distinct and detailed Ideal Customer Profile (ICP) based on the 'Our Company Profile' provided below. This ICP must be actionable for sales and marketing outreach. All information within the ICP, including persona details, company characteristics, goals, pain points, and outreach context, must be logically derived from and directly relevant to 'Our Company Profile,' avoiding any generic or random suggestions.
  //         **Our Company Profile:** *
  //         Industry:${business.industry}
  //         Core Value Proposition:${business.valueProposition}
  //         Main Products/Services:${productService}
  //         Target Audience:${business.businessType}
  //         **Task Instructions:**`
  partOnePrompt = `You are an expert B2B marketing and sales strategist AI assistant. Your task is to generate one distinct and detailed Ideal Customer Profile (ICP) based on the 'Our Company Profile' provided below. This ICP must be actionable for sales and marketing outreach. All information within the ICP, including persona details, company characteristics, goals, pain points, and outreach context, must be logically derived from and directly relevant to 'Our Company Profile,' avoiding any generic or random suggestions.
          **Our Company Profile:** *
         * { 'industry': ${business.industry},
         * 'core_value_proposition': ${business.valueProposition},
         * 'products_services':  ${productService}`
  const aiResponse: any = await PerPlexityService.generateICPDetails(business, title, partOnePrompt);

  console.log("aiResponse-", aiResponse);
  //  const y = extractJsonFromSummary(aiResponse);
  //  console.log("y---o",y);

  let aiData = {};
  if (aiResponse) {
    try {
      aiData = JSON.parse(aiResponse)[0];
      console.log("aiData----", aiData);

    } catch (error) {
      logger.info("ICPData---------er", error)
      // If parsing fails, use the response as is
      aiData = { summary: aiResponse };
    }
  }

  logger.info((aiData as any))
  const persona: any = aiData;

  console.log("persona----1", persona);


  const formattedICP = {
    businessId,
    title,
    summary: persona.in_a_few_words_summary,
    jobTitle: persona.role_and_responsibilities?.target_job_titles || "",
    rolesResponsibilites: persona.role_and_responsibilities ? JSON.stringify(persona.role_and_responsibilities) : "",
    companyDetail: persona.company_information ? JSON.stringify(persona.company_information) : "",
    ageRange: persona.demographics?.age,
    location: persona.company_information?.locations,
    industry: JSON.stringify(persona.company_information?.industries),
    goalsAndObjectives: persona.goals_and_challenges ? JSON.stringify(persona.goals_and_challenges) : "",
    outReach: persona.outreach_context ? JSON.stringify(persona.outreach_context) : "",
    imageUrl: persona.imageUrl || personaImages[Math.floor(Math.random() * personaImages.length)],
    // goalsAndObjectives: Array.isArray(persona.goals_and_objectives)
    //   ? persona.goals_and_objectives.join(', ')
    //   : Array.isArray(persona.goalsAndObjectives)
    //     ? persona.goalsAndObjectives.join(', ')
    //     : persona.goals_and_objectives || persona.goalsAndObjectives || '',
    painPoints: Array.isArray(persona.pain_points)
      ? persona.pain_points.join(', ')
      : '',
    preferredChannels: Array.isArray(persona.preferred_communication_channels)
      ? persona.preferred_communication_channels.join(', ')
      : '',
    decisionMakingRole: persona.decision_making_role,
    companySize: persona.company_information?.company_size
  };
  const icp = await ICPService.createICP({
    // businessId,
    // title,
    // ...icpData,
    ...formattedICP
  });

  res.status(201).json({
    message: 'ICP created successfully',
    icp: { ...icp, prompt: partOnePrompt }
  });
});

const allowedKeys = new Set(['title','ageRange', 'jobTitle',//"companyDetail","location","goalsAndObjectives","pathToPurchase", // newly added
  'name', 'gender', 'summary', 'age', 'profile_pic_url', 'position', 'location_city', 'location_country',
  'personality_traits', 'communication_preferences', 'values_motivators', 'hobbies', 'influence_network',
  'goals_obj_responsibilities', 'goals_obj_pain_points', 'goals_obj_metric_affected', 'goals_obj_tactical_problem',
  'goals_obj_root_cause', 'goals_obj_business_impact', 'goals_obj_dream_outcome', 'goals_obj_social_media',
  'tech_stack_current', 'tech_adoption_pattern', 'integration_requirements', 'digital_transformation_stage',
  'compliance_requirements', 'company_size', 'company_industries', 'company_revenue_growth',
  'company_location_city', 'company_location_country', 'company_b2b_b2c', 'company_targets',
  'company_growth_indicators', 'company_competitive_position', 'buying_process_complexity',
  'purchase_authority_level', 'evaluation_criteria_primary', 'evaluation_criteria_secondary',
  'vendor_selection_process', 'risk_tolerance_profile', 'reference_requirements', 'buying_triggers',
  'seasonal_buying_patterns', 'competitive_displacement_signals', 'expansion_triggers', 'urgency_accelerators',
  'lifetime_value_predictors', 'upsell_expansion_potential', 'referral_probability', 'retention_risk_factors',
  'deal_size_influencers', 'out_touchpoints', 'out_message_resonance', 'out_timing_optimization',
  'out_personalization_hooks', 'out_social_proof_preferences', 'out_alternatives', 'out_risk_of_inaction',
  'out_value_proposition_alignment', 'out_free_resource_strategy', 'out_tone_optimization',
  'path_discovery_channels', 'path_evaluation_process', 'path_decision_timeline',
  'path_implementation_planning', 'path_objection_patterns', 'path_success_validation',
  'scoring_positive_indicators', 'scoring_negative_signals', 'scoring_intent_weights', 'scoring_firmographic_multipliers',
  'scoring_timing_factors'
]);

const createICP = catchAsync(async (req, res): Promise<any> => {
  let partOnePrompt: string;
  const { businessId, userId, title, ...icpData } = req.body;

  if (!businessId || !title) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Business ID and title are required');
  }


  // Get business info for AI generation
  const business: any = await BusinessService.findBusinessByDomain(req.body.domain, userId);

  console.log("userId---", business);

  // Generate ICP details using AI
  // const businessInfo = business ? `${business.summary} - ${business.valueProposition}` : '';

  // const productService = business.keyProductsOrServices.map((p: { name: string }) => p.name).join(', ');
  const valuePropositionArray = business.valueProposition.split('\n');

  partOnePrompt = `You are an expert B2B revenue strategist and AI-powered customer intelligence specialist combining traditional ICP development with cutting-edge predictive analytics, intent data analysis, psychographic profiling, and technographic intelligence to maximize conversion rates and lifetime value for AlphaGrowth.ai's multi-channel outreach platform 15.

  ANALYSIS INPUT:
@industry_list = ${business.industry}
@description =${business.summary}
@cvp_key_diff_primary_unique_advantage_vs_alternatives =  ${valuePropositionArray[0]}
@cvp_key_diff_secondary_competitive_edge = ${valuePropositionArray[1]}
@cvp_key_diff_third_distinctive_capability = ${valuePropositionArray[2]}
@pro_ser_primary_offering = ${business.keyProductsOrServices[0].name}
@pro_ser_secondary_offering = ${business.keyProductsOrServices[1].name}
@pro_ser_additional_service = ${business.keyProductsOrServices[2].name}
`
  const aiResponse: any = await OpenAIService.generateICPDetails(business, title, partOnePrompt);



  console.log("✅ End of aiResponse logging", aiResponse);
  const result = parseCustomTaggedInput(aiResponse);
  console.log("result---", result);

  // res.status(201).json({
  //   message: 'ICP created successfully',
  //   icp: { aiResponse:aiResponse  }
  // });

  let aiData = {};


  const persona: any = aiData;
  console.log("result---", result.profile_pic_url);


  // const { setNo,age, ...cleanedResult } = result;
  const { setNo, age, sc, ...rest } = result;

  // Define all allowed keys (as per your spec)


  // Filter only allowed keys and stringify arrays
  const cleanedResult: any = Object.fromEntries(
    Object.entries(rest)
      .filter(([key]) => allowedKeys.has(key))
      .map(([key, value]) => [
        key,
        Array.isArray(value) ? value.join(', ') : value
      ])
  );



  const formattedICP = {
    businessId,
    ...cleanedResult,
    ageRange: age,
    title: result.position,
    // summary: persona.in_a_few_words_summary,
    jobTitle: result.position,
    rolesResponsibilites: persona.role_and_responsibilities ? JSON.stringify(persona.role_and_responsibilities) : "",
    companyDetail: persona.company_information ? JSON.stringify(persona.company_information) : "",
    // ageRange: persona.demographics?.age,
    location: persona.company_information?.locations,
    industry: JSON.stringify(persona.company_information?.industries),
    goalsAndObjectives: persona.goals_and_challenges ? JSON.stringify(persona.goals_and_challenges) : "",
    outReach: persona.outreach_context ? JSON.stringify(persona.outreach_context) : "",
    imageUrl: result.imageUrl || personaImages[Math.floor(Math.random() * personaImages.length)],

    painPoints: Array.isArray(persona.pain_points)
      ? persona.pain_points.join(', ')
      : '',
    preferredChannels: Array.isArray(persona.preferred_communication_channels)
      ? persona.preferred_communication_channels.join(', ')
      : '',
    decisionMakingRole: persona.decision_making_role,
    companySize: persona.company_information?.company_size
  };
  const icp = await ICPService.createICP({
    // businessId,
    // title,
    // ...icpData,
    ...formattedICP
  });

  res.status(201).json({
    message: 'ICP created successfully',
    icp: { ...icp, prompt: partOnePrompt }
  });
});

function parseCustomTaggedInput(input: any): any {
  const lines = input.trim().split('\n');
  const result: any = {};

  lines.forEach((line: any) => {
    line = line.trim();

    // Skip special markers like @start, @end, and empty lines
    if (line === '@start' || line === '@end' || line === '' || line == 'setNo' || line == '@setNo') return;

    if (line.startsWith('@')) {
      const [key, ...rest] = line.split('=');
      const rawKey = key.replace('@', '').trim();
      const value = rest.join('=').trim();

      // Handle array values (but skip for URLs)
      if (value.includes(',') && !value.includes('http')) {
        result[rawKey] = value.split(',').map((v: any) => v.trim());
      } else {
        result[rawKey] = value;
      }
    }
  });

  return result;
}



const getAllICPs = catchAsync(async (req, res): Promise<any> => {
  const { userId } = req.body;

  if (!userId) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'User ID is required');
  }

  const icps = await ICPService.findICPsByUserId(userId);

  res.status(200).json({
    message: 'ICPs retrieved successfully',
    icps
  });
});

const getICPDetail = catchAsync(async (req, res): Promise<any> => {
  const { icpId } = req.query;

  if (!icpId) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'ICP ID is required');
  }

  const icp = await ICPService.findICPById(icpId as string);

  if (!icp) {
    throw new ApiError(httpStatus.NOT_FOUND, 'ICP not found');
  }

  res.status(200).json({
    message: 'ICP details retrieved',
    icp
  });
});

const updateICP = catchAsync(async (req, res): Promise<any> => {
  const { icpId, userId, businessId, ...updateData } = req.body;

  console.log("updateData----",updateData);


  if (!icpId) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'ICP ID is required');
  }

  const cleanedResult: any = Object.fromEntries(
    Object.entries(updateData)
      .filter(([key]) => allowedKeys.has(key))
      .map(([key, value]) => [
        key,
        Array.isArray(value) ? value.join(', ') : value
      ])
  );
console.log("cleanedResult--",cleanedResult);

  const icp = await ICPService.updateICP(icpId, cleanedResult);

  res.status(200).json({
    message: 'ICP updated successfully',
    icp
  });
});

const createGTM = catchAsync(async (req, res): Promise<any> => {
  const { businessId, userId, goals, targetAudienceICPId, coreValueProposition, keyCustomerPainPoint, gtmName, gtmDuration, mainObjectives, targetCount, targetTimeFrameInDays, ...gtmData } = req.body;

  if (!businessId || !targetAudienceICPId || !gtmName || !goals) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Business ID, ICP ID,goals and GTM name are required');
  }
  console.log("gtmData----", gtmData);


  // Get business and ICP info for AI generation
  const business = await BusinessService.findBusinessByDomain(req.body.domain || '', userId);
  const icp = await ICPService.findICPById(targetAudienceICPId);

  const businessInfo = business ? `${business.summary} - ${business.valueProposition}` : '';
  const icpInfo = icp ? `${icp.title} - ${icp.painPoints}` : '';

  // const aiResponse = await OpenAIService.generateGTMStrategy(businessInfo, icpInfo);

  let aiData: any = {};
  // if (aiResponse) {
  //   try {
  //     // aiData = JSON.parse(aiResponse);
  //   } catch (error) {
  //     // aiData = { summary: aiResponse };
  //   }
  // }



  const formattedICP = {
    goals,
    businessId,
    targetAudienceICPId,
    targetCount: (targetCount || 100),
    targetTimeFrameInDays: (targetTimeFrameInDays || 30),
    gtmName,
    // mainObjectives: aiData?.main_objectives ? JSON.stringify(aiData?.main_objectives) : '',
    mainObjectives: mainObjectives,
    keyCustomerPainPoint,
    coreValueProposition,
    gtmDuration: gtmDuration ? parseInt(gtmDuration) : gtmDuration
    // keyCustomerPainPoint: aiData?.key_customer_pain_points ? JSON.stringify(aiData?.key_customer_pain_points) : '',
    // coreValueProposition: aiData?.core_value_proposition


  };


  const gtm = await GTMService.createGTMStrategy({
    ...formattedICP
    // businessId,
    // targetAudienceICPId,
    // gtmName,
    // targetCount: targetCount || 100,
    // targetTimeFrameInDays: targetTimeFrameInDays || 30,
    // ...gtmData,
    // ...aiData
  });
const dat = {
  gtmId: gtm?.id || '',
  userId,
  name: gtmName || 'Untitled Campaign', // ✅ Add this line
  gtm_name: gtmName || 'test',
  objective: mainObjectives || '',
  success_metric: keyCustomerPainPoint || '',
  target: targetCount || 100,
  pain_point: keyCustomerPainPoint || 'test',
  value_prop: coreValueProposition || '',
  audience: ""
};

  const campaign = await CampaignService.createCampaign(dat)

  res.status(201).json({
    message: 'GTM strategy created successfully',
    gtm,
campaign
  });
});

const updateGTM = catchAsync(async (req, res): Promise<any> => {
  const { gtmId ,updateData} = req.body;

  if (!gtmId) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'GTM ID is required');
  }

  const gtm = await GTMService.updateGTMStrategy(gtmId, updateData);

  res.status(200).json({
    message: 'GTM strategy updated successfully',
    gtm
  });
});

const getAllGTM = catchAsync(async (req, res): Promise<any> => {
  const { userId } = req.body;

  if (!userId) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'User ID is required');
  }

  const gtmStrategies = await GTMService.findGTMStrategiesByUserId(userId);

  res.status(200).json({
    message: 'GTM strategies retrieved successfully',
    gtmStrategies
  });
});

const getGTMById = catchAsync(async (req, res): Promise<any> => {
  const { gtmId } = req.query;

  if (!gtmId) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'GTM ID is required');
  }

  const gtm = await GTMService.findGTMStrategyById(gtmId as string);

  if (!gtm) {
    throw new ApiError(httpStatus.NOT_FOUND, 'GTM strategy not found');
  }

  res.status(200).json({
    message: 'GTM strategy details retrieved',
    gtm
  });
});

const bgeneratepointandporposition = catchAsync(async (req, res): Promise<any> => {
  const {
    gtm_id,
    gtmName,
    mainObjectives,
    goals,
    targetAudienceICPId,
    keyCustomerPainPoint,
    coreValueProposition,
    gtmDuration,
    userId,
    business_id,
    generatedPropmt = ""
  } = req.body;

  // Constants for validation messages
  const ERROR_INVALID_INPUT = 'Invalid or missing input fields.';
  const ERROR_GTM_NOT_FOUND = 'GTM not found or does not belong to the user/business.';
  const ERROR_BUSINESS_NOT_FOUND = 'Business not found or does not belong to user.';
  const ERROR_ICP_NOT_FOUND = 'ICP not found or does not belong to the business.';
  const ERROR_INVALID_GOALS = 'Invalid goals format or empty goals.';

  // Basic input validation
  if (
    !gtmName || typeof gtmName !== 'string' ||
    !mainObjectives || typeof mainObjectives !== 'string' ||
    !goals || typeof goals !== 'string' ||
    !targetAudienceICPId || typeof targetAudienceICPId !== 'string' ||
    !business_id || typeof business_id !== 'string'
  ) {

    res.status(400).json({ error: ERROR_INVALID_INPUT });
    return;
  }

  // Check if GTM exists and belongs to the user
  const existingGTM = await prisma.gTMStrategy.findFirst({
    where: { id: gtm_id, businessId: business_id },
  });

  if (!existingGTM) {
    res.status(404).json({ error: ERROR_GTM_NOT_FOUND });
    return;
  }

  // Check if the business exists and belongs to the user
  const business = await prisma.business.findFirst({
    where: { id: business_id },
  });

  if (!business) {
    res.status(404).json({ error: ERROR_BUSINESS_NOT_FOUND });
    return;
  }

  // Check if the ICP exists and belongs to the business
  const icp: any = await prisma.iCP.findFirst({
    where: { id: targetAudienceICPId, businessId: business_id },
  });

  if (!icp) {
    res.status(400).json({ error: ERROR_ICP_NOT_FOUND });
    return;
  }

  let gtmGoals = '';
  if (goals) {
    type Goal = { goal: string; count: number };
    const parsedGoals: Goal[] = typeof goals === 'string' ? JSON.parse(goals) : goals;
    gtmGoals = parsedGoals.length ? parsedGoals.map((p) => p.goal).join(', ') : '';
  } else {
    res.status(400).json({ error: ERROR_INVALID_GOALS });
    return;
  }

  let departments = '';
  if (icp.rolesResponsibilites) {
    const rolesResponsibilites = JSON.parse(icp.rolesResponsibilites);
    departments = rolesResponsibilites?.relevant_departments ?? '';
  }

  let industries = '';
  let companySize = '';
  let locations = '';
  if (icp.companyDetail) {
    const companyDetail = JSON.parse(icp.companyDetail);
    industries = companyDetail?.industries.join(', ') ?? '';
    companySize = companyDetail.company_size ?? '';
    locations = companyDetail.locations ?? '';
  }

  let goalsAndObjectives;
  let challenges = '';
  let aspirations = '';
  let likelyObjections = '';
  if (icp.goalsAndObjectives) {
    goalsAndObjectives = icp.goalsAndObjectives;
    // challenges = goalsAndObjectives?.common_pain_points.join(', ') ?? '';
    // aspirations = goalsAndObjectives.primary_goals.join(', ') ?? '';
    // likelyObjections = goalsAndObjectives.metrics_they_care_about.join(', ') ?? '';
  }

  let communicationChannels = '';
  let suggestedTone = '';
  //   if (icp.outReach) {
  //     const outReach = JSON.parse(icp.outReach);
  //     communicationChannels = outReach?.preferred_communication_channels.join(', ') ?? '';
  //     suggestedTone = outReach.suggested_tone_of_voice.join(', ') ?? '';
  //   }
  // console.log("o---0",icp.outReach);
  let prompt;
  if (!generatedPropmt) {
    prompt = `
      You are a B2B marketing strategist.

      Given the following inputs, generate a JSON array containing the top one key **pain points** and corresponding **value propositions** from the perspective of the target persona.

      Please respond only with the raw JSON array, with no explanation or formatting.

      Inputs:
      - GTM Title: ${(gtmName) ? gtmName : 'Not Specified'}
      - GTM Objective: ${(mainObjectives) ? mainObjectives : 'Not Specified'}
      - GTM Goals: ${(gtmGoals) ? gtmGoals : 'Not Specified'}
      - Ideal Customer Profile (ICP) Details for this GTM Goal:
            * ICP Name/Title: ${icp.title}
            * Target Job Titles/Roles: ${icp.jobTitle}
            * Industries: ${industries}
            * Company Size: ${companySize}
            * Location(s): ${locations}

            * goalsAndObjectives : ${goalsAndObjectives}


            * Keywords/Interests: ${departments}

      only one JSON object representing a pain point and value proposition where the pain point is "Supplier Quality Index (SQI)".
      Respond with only the JSON — no markdown, no explanation. JSON array should follow this structure:
      {
        "painPoint": "short description of a key challenge",
        "valueProposition": "a clear value your solution provides to address that pain point"
      }
    `;
  } else {
    prompt = generatedPropmt;
  }

  console.log(prompt);
  console.log("o---6");

  let result = await PerPlexityService.askAIWithPrompt(prompt);
  console.log("result", result);
  const parsedResult = typeof result === 'string' ? JSON.parse(result) : result;


  const { painPoint, valueProposition } = parsedResult[0] || {};

  const generatedData = {
    painPoint: painPoint,
    valueProposition: valueProposition
  };

  res.status(200).json({ 'message': "GTM Content is Generated Successfully", "data": generatedData, prompt: prompt });
});

const generatepointandporposition = catchAsync(async (req, res): Promise<any> => {
  const {
    // gtm_id,
    gtmName,
    mainObjectives,
    goals,
    targetAudienceICPId,
    keyCustomerPainPoint,
    coreValueProposition,
    gtmDuration,
    userId,
    businessId,
    generatedPropmt = ""
  } = req.body;
  const business_id = businessId;
  // Constants for validation messages
  const ERROR_INVALID_INPUT = 'Invalid or missing input fields.';
  const ERROR_GTM_NOT_FOUND = 'GTM not found or does not belong to the user/business.';
  const ERROR_BUSINESS_NOT_FOUND = 'Business not found or does not belong to user.';
  const ERROR_ICP_NOT_FOUND = 'ICP not found or does not belong to the business.';
  const ERROR_INVALID_GOALS = 'Invalid goals format or empty goals.';

  // Basic input validation
  if (
    !gtmName || typeof gtmName !== 'string' ||
    !mainObjectives || typeof mainObjectives !== 'string' ||
    !goals || typeof goals !== 'string' ||
    !targetAudienceICPId || typeof targetAudienceICPId !== 'string' ||
    !business_id || typeof business_id !== 'string'
  ) {
    console.log("p---", typeof business_id);

    res.status(400).json({ error: ERROR_INVALID_INPUT });
    return;
  }

  // Check if GTM exists and belongs to the user
  // const existingGTM = await prisma.gTMStrategy.findFirst({
  //   where: { id: gtm_id, businessId: business_id },
  // });

  // if (!existingGTM) {
  //   res.status(404).json({ error: ERROR_GTM_NOT_FOUND });
  //   return;
  // }

  // Check if the business exists and belongs to the user
  const business = await prisma.business.findFirst({
    where: { id: business_id },
  });

  if (!business) {
    res.status(404).json({ error: ERROR_BUSINESS_NOT_FOUND });
    return;
  }

  // Check if the ICP exists and belongs to the business
  const icp: any = await prisma.iCP.findFirst({
    where: { id: targetAudienceICPId, businessId: business_id },
  });

  if (!icp) {
    res.status(400).json({ error: ERROR_ICP_NOT_FOUND });
    return;
  }

  let gtmGoals = '';
  if (goals) {
    type Goal = { goal: string; count: number };
    console.log("goals-", goals);

    const parsedGoals: Goal[] = typeof goals === 'string' ? JSON.parse(goals) : goals;
    gtmGoals = parsedGoals.length ? parsedGoals.map((p) => p.goal).join(', ') : '';
  } else {
    res.status(400).json({ error: ERROR_INVALID_GOALS });
    return;
  }

  let departments = '';
  if (icp.rolesResponsibilites) {
    const rolesResponsibilites = JSON.parse(icp.rolesResponsibilites);
    departments = rolesResponsibilites?.relevant_departments ?? '';
  }

  let industries = '';
  let companySize = '';
  let locations = '';
  if (icp.companyDetail) {
    const companyDetail = JSON.parse(icp.companyDetail);
    industries = companyDetail?.industries.join(', ') ?? '';
    companySize = companyDetail.company_size ?? '';
    locations = companyDetail.locations ?? '';
  }

  let goalsAndObjectives;
  let challenges = '';
  let aspirations = '';
  let likelyObjections = '';
  if (icp.goalsAndObjectives) {
    goalsAndObjectives = icp.goalsAndObjectives;
    // challenges = goalsAndObjectives?.common_pain_points.join(', ') ?? '';
    // aspirations = goalsAndObjectives.primary_goals.join(', ') ?? '';
    // likelyObjections = goalsAndObjectives.metrics_they_care_about.join(', ') ?? '';
  }

  let communicationChannels = '';
  let suggestedTone = '';
  //   if (icp.outReach) {
  //     const outReach = JSON.parse(icp.outReach);
  //     communicationChannels = outReach?.preferred_communication_channels.join(', ') ?? '';
  //     suggestedTone = outReach.suggested_tone_of_voice.join(', ') ?? '';
  //   }
  // console.log("o---0",icp.outReach);
  let prompt;
  if (!generatedPropmt) {
    prompt = `
      You are a B2B marketing strategist.

      Given the following inputs, generate a JSON array containing the top one key **pain points** and corresponding **value propositions** from the perspective of the target persona.

      Please respond only with the raw JSON array, with no explanation or formatting.

      Inputs:
      - GTM Title: ${(gtmName) ? gtmName : 'Not Specified'}
      - GTM Objective: ${(mainObjectives) ? mainObjectives : 'Not Specified'}
      - GTM Goals: ${(gtmGoals) ? gtmGoals : 'Not Specified'}
      - Ideal Customer Profile (ICP) Details for this GTM Goal:
            * ICP Name/Title: ${icp.title}
            * Target Job Titles/Roles: ${icp.jobTitle}
            * Industries: ${industries}
            * Company Size: ${companySize}
            * Location(s): ${locations}

            * goalsAndObjectives : ${goalsAndObjectives}


            * Keywords/Interests: ${departments}


    `;
  } else {
    prompt = generatedPropmt;
  }

  console.log(prompt);
  console.log("o---6");
  let allPrompt = prompt + `   only one JSON object representing a pain point and value proposition where the pain point is "Supplier Quality Index (SQI)".
      Respond with only the JSON — no markdown, no explanation. JSON  should follow this structure and is allways array of object:
      {
        "painPoint": "short description of a key challenge",
        "valueProposition": "a clear value your solution provides to address that pain point"
      }`
  console.log("allPrompt---", allPrompt);

  let result = await OpenAIService.askAIWithPrompt(allPrompt);
  console.log("result  g", result);
  const parsedResult = typeof result === 'string' ? JSON.parse(result) : result;


  const { painPoint, valueProposition } = parsedResult[0] || {};

  const generatedData = {
    painPoint: painPoint,
    valueProposition: valueProposition
  };

  res.status(200).json({ 'message': "GTM Content is Generated Successfully", "data": generatedData, prompt: prompt });
});


export default {
  generatepointandporposition,
  getuserByEmail,
  registerUser,
  loginUser,
  loginWithGoogle,
  loginWithLinkedIn,
  domainDetail,
  getBusinessInformation,
  updateBusinessInformation,
  createICP,
  getAllICPs,
  getICPDetail,
  updateICP,
  createGTM,
  updateGTM,
  getAllGTM,
  getGTMById
};
