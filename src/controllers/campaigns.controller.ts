import catchAsync from '../utils/catchAsync';
import CampaignService from '../services/campaign.services';
import PerPlexityService from '../services/perplexity.service';
import { log } from 'console';
import { BusinessService, GTMService, ICPService, OpenAIService } from '../services';
import { SUCCESS_RESPONSE, BAD_REQUEST, SERVER_ERROR_RESPONSE } from '../apiResponse';
// import { extractJsonFromResponse } from './onBoarding.controller';

const allowedStatuses = ['draft', 'active', 'paused', 'completed'];


const listCampaigns = catchAsync(async (req, res): Promise<any> => {

  const { userId } = req.body

  const campaigns = await CampaignService.findMany(userId); // fetch all campaigns
  res.status(200).json({
    status: true,
    data: campaigns
  });
});

const saveCampaignFlow = catchAsync(async (req, res) => {
  const { campaignId, nodes, edges } = req.body;

  if (!campaignId || !Array.isArray(nodes) || !Array.isArray(edges)) {
    res.status(400).json({ status: false, message: 'Missing or invalid data' });
    return;
  }

  await CampaignService.saveCampaignFlow(campaignId, nodes, edges);
  const flow = await CampaignService.getCampaignFlow(campaignId);
  res.status(200).json({ status: true, message: 'Campaign flow saved successfully', data: flow });
});

const generateCampaignFlowByAi = catchAsync(async (req, res) => {

  const { campaign_id, icp_id, gtm_id } = req.body;

  // const IcpDetail = await  ICPService.findICPById(icp_id);
  const campaignDetail = await CampaignService.findCampaignById(campaign_id);
  console.log("campaignDetail===", campaignDetail);

  const gtmDetail = await GTMService.findGTMStrategyById(campaignDetail?.gtmDetail?.id || "");

  const businessDetail = await BusinessService.findBusinessById(gtmDetail?.business?.id);
  const valuePropositionArray = businessDetail?.valueProposition?.split('\n');
  console.log("gtmDetail--------", gtmDetail?.icp);
  // console.log("businessDetail---------",businessDetail);

  const icpDetail = gtmDetail?.icp;

  const safeValuePropositionArray = valuePropositionArray ?? [];
  const safeValueProductOrServices = businessDetail?.keyProductsOrServices ?? []

  const prompt = `#Multi-Channel Outreach Sequence Generation Prompt Template

Prompt Document Index
## Instructions
## Key Objectives
        ## Available Actions and conditions
## Input Data Structure
## Sequence Generation Requirements
        ## Output Format Required
## Content Rules:
        ## Sample Final Output Json Object
        The response must be a clean raw JSON array only. Do not include any description, heading, or explanation text. Do not wrap it in markdown (e.g., json or ). The response must begin with [ and end with ]. It must be directly parsable using JSON.parse() in JavaScript with no pre-processing required. Do not add line breaks before or after the JSON. Only the raw array. All object keys must be double-quoted (e.g., key: value). Do not use single quotes or unquoted property names. Do not include comments, trailing commas, or any invalid syntax. Output must strictly follow valid JSON format. Ensure all opening brackets { and [ have corresponding closing brackets, and avoid partial or truncated objects to prevent JSON parsing errors All string values must use only valid JSON escapes and also not give me any note at beging or ending and dynamic variable should repaced value or blank but not to be use bracket
## Quality Assurance Checklist
## Final Deliverable


## Instructions
===============
You are an expert sales sequence strategist and multi-channel outreach architect.
Your task is to create a sophisticated, data-driven outreach sequence that leverages psychological triggers,
optimal timing patterns, and multi-channel orchestration to maximize engagement and conversion rates.

## Key Objectives
===============
- Design a logical, step-by-step outreach sequence using the provided actions and conditions
- Ensure sequences are tailored to the specific ICP and aligned with GTM objectives
- Optimize for personalization at scale and measurable business outcomes
- Apply proven best practices for timing, messaging, and channel selection

## Available Actions and conditions
===============

**LinkedIn Actions**
{
  'id':1,
  'type':'action',
  'name':'Visit Profile',
  'key':'action_visit_profile'
  'channel':'LinkedIn',
  'hasContent':false,
},
{
  'id':2,
  'type':'action',
  'name':'Send Invitation',
  'key':'action_invitation'
  'channel':'LinkedIn',
  'hasContent':true,
  'has_words_limit':true,
  'words_limit':100
  'content':''
},
{
  'id':3,
  'type':'action',
  'name':'Send Message',
  'key':'action_send_message'
  'channel':'LinkedIn',
  'hasContent':true,
  'has_words_limit':false,
  'words_limit':null,
  'content':''
},
{
  'id':4,
  'type':'action',
  'name':'AI Voice Message',
  'key':'action_ai_voice_message'
  'channel':'LinkedIn',
  'hasContent':true,
  'has_words_limit':false,
  'words_limit':null,
  'content':''
},
{
  'id':5,
  'type':'action',
  'name':'Like Post',
  'key':'action_list_post'
  'channel':'LinkedIn',
  'hasContent':false
}

**LinkedIn Conditions**
{
  'id':6,
  'type':'condition',
  'name':'Accepted Invite',
  'key':'condition_accepted_invite'
  'channel':'LinkedIn',
  'branches': {
    'true': {
      'label': 'Yes'
    },
    'false': {
      'label': 'No'
    }
  }
},
{
  'id':7,
  'type':'condition',
  'name':'Open LinkedIn Message',
  'key':'condition_open_message'
  'channel':'LinkedIn',
  'branches': {
    'true': {
      'label': 'Yes'
    },
    'false': {
      'label': 'No'
    }
  }
}
**Email Actions**
{
  'id':8,
  'type':'action',
  'name':'Send Email',
  'key':'action_send_email'
  'channel':'Email',
  'hasContent':true,
  'has_words_limit':false,
  'words_limit':null,
 "content": {
  "subject": "Subject Line here",
  "body": "Body content here"
}

}

**Email Conditions**
{
  'id':9,
  'type':'condition',
  'name':'Has Professional Email',
  'key':'condition_has_email'
  'channel':'Email',
  'branches': {
    'true': {
      'label': 'Yes'
    },
    'false': {
      'label': 'No'
    }
  }
},
{
  'id':10,
  'type':'condition',
  'name':'Email Verified',
  'key':'condition_is_email_verified'
  'channel':'Email',
  'branches': {
    'true': {
      'label': 'Yes'
    },
    'false': {
      'label': 'No'
    }
  }
},
{
  'id':11,
  'type':'condition',
  'name':'Open Email',
  'key':'condition_open_email'
  'channel':'Email',
  'branches': {
    'true': {
      'label': 'Yes'
    },
    'false': {
      'label': 'No'
    }
  }
},
{
  'id':12,
  'type':'condition',
  'name':'Link Clicked',
  'key':'condition_link_clicked'
  'channel':'Email',
  'branches': {
    'true': {
      'label': 'Yes'
    },
    'false': {
      'label': 'No'
    }
  }
}

**Call Actions**
{
  'id':13
  'type':'action',
  'name':'Call',
  'key':'action_call'
  'channel':'Call',
  'hasContent':false
}

**Call Conditions**
{
  'id':14,
  'type':'condition',
  'name':'Has Phone Number',
  'key':'condition_has_phone_number'
  'channel':'Call',
  'branches': {
    'true': {
      'label': 'Yes'
    },
    'false': {
      'label': 'No'
    }
  }
}

**Task Actions**
{
  'id':13
  'type':'action',
  'name':'Create Task',
  'key':'action_create_task'
  'channel':'Task',
  'hasContent':false
}


## Input Data Structure
===============
Company Profile
- @industry_list =  ${icpDetail?.company_industries}
- @description =${businessDetail?.summary}

**Core Value Propositions**
- @primary_unique_advantage_vs_alternatives =${safeValuePropositionArray?.length > 0 && safeValuePropositionArray[0]}
- @secondary_competitive_edge = ${safeValuePropositionArray?.length > 0 && safeValuePropositionArray[1]}
- @third_distinctive_capability = ${safeValuePropositionArray?.length > 0 && safeValuePropositionArray[2]}

**Product and Service Offerings**
- @primary_offering = ${safeValueProductOrServices?.length > 0 && safeValueProductOrServices[0]?.name}
- @secondary_offering =${safeValueProductOrServices?.length > 0 && safeValueProductOrServices[1]?.name}
- @additional_service =${safeValueProductOrServices?.length > 0 && safeValueProductOrServices[2]?.name}

ICP Intelligence Framework
**CORE PERSONA INTELLIGENCE:**

- @name = ${icpDetail?.name}
- @gender =${icpDetail?.gender}
- @age = ${icpDetail?.ageRange}
- @position = ${icpDetail?.position}
- @location_city = ${icpDetail?.location_city}
- @location_country = ${icpDetail?.location_country}

**PSYCHOGRAPHIC & BEHAVIORAL PROFILE:**

- @personality_traits = ${icpDetail?.personality_traits}
- @communication_preferences = ${icpDetail?.communication_preferences}
- @values_motivators =  ${icpDetail?.values_motivators}
- @influence_network =  ${icpDetail?.influence_network}

**REVENUE-FOCUSED RESPONSIBILITIES:**

- @goals_obj_responsibilities =  ${icpDetail?.goals_obj_responsibilities}
- @goals_obj_pain_points =  ${icpDetail?.goals_obj_pain_points}
- @goals_obj_metric_affected =  ${icpDetail?.goals_obj_metric_affected}
- @goals_obj_tactical_problem = ${icpDetail?.goals_obj_tactical_problem}
- @goals_obj_root_cause = ${icpDetail?.goals_obj_root_cause}
- @goals_obj_business_impact = ${icpDetail?.goals_obj_business_impact}
- @goals_obj_dream_outcome =${icpDetail?.goals_obj_dream_outcome}

**BUYING BEHAVIOR & DECISION PROCESS:**

- @buying_process_complexity = ${icpDetail?.buying_process_complexity}
- @purchase_authority_level = ${icpDetail?.purchase_authority_level}
- @evaluation_criteria_primary = ${icpDetail?.evaluation_criteria_primary}
- @vendor_selection_process = ${icpDetail?.vendor_selection_process}
- @risk_tolerance_profile = ${icpDetail?.risk_tolerance_profile}

**OUTREACH OPTIMIZATION INTELLIGENCE:**

@out_touchpoints = ${icpDetail?.out_touchpoints}
@out_message_resonance = ${icpDetail?.out_message_resonance}
@out_timing_optimization =  ${icpDetail?.out_timing_optimization}
@out_personalization_hooks =  ${icpDetail?.out_personalization_hooks}
@out_alternatives =  ${icpDetail?.out_alternatives}
@out_value_proposition_alignment = ${icpDetail?.out_value_proposition_alignment}


GTM Form Fields
Campaign Strategy Framework

@GTM_Name = ${gtmDetail?.gtmName}
@MY_MAIN_OBJECTIVE_IS =${gtmDetail?.mainObjectives}
@success_measurement = ${gtmDetail?.goals}
@TARGET_AUDIENCE_FOR_THIS_GOAL = ${gtmDetail?.coreValueProposition}
@main_pain_point_solved =${gtmDetail?.keyCustomerPainPoint}
@desired_GTM_duration_weeks =${gtmDetail?.gtmDuration}


## Sequence Generation Requirements
===============

1. Strategic Foundation
- Analyze the provided ## Input Data Structure company profile and ICP data to identify the most compelling value propositions
- Map the buyer's journey stages and decision-making process
- Determine optimal channel mix based on ICP communication preferences and engagement patterns
- Establish clear success metrics aligned with GTM objectives

2. Sequence Architecture (Phase wise data structure can be map with @desired_GTM_duration_weeks)
Create a multi-channel sequence that includes:

**Opening Moves (Days 1-3):**
- LinkedIn profile research and engagement
- Strategic connection requests with personalized messaging
- Initial value-driven touchpoints

**Nurturing Phase (Days 4-14):**
- Multi-channel follow-up strategy
- Educational content delivery
- Social proof integration
- Behavioral trigger responses

**Acceleration Phase (Days 15-21):**
- Direct outreach intensification
- Scarcity and urgency elements
- Call-to-action optimization
- Objection handling sequences

**Final Push (Days 22-28):**
- Last-chance messaging
- Alternative offer presentations
- Referral requests
- Graceful exit strategies

3. Timing Optimization
- Apply research-backed timing principles (50-70% LinkedIn connection acceptance rates)
- Implement optimal wait times between touchpoints
- Consider time zone and business hour preferences
- Factor in industry-specific buying cycles

4. Personalization Framework
- Leverage ICP psychographic data for message customization
- Incorporate company-specific pain points and value propositions
- Use dynamic content blocks for scale personalization
- Apply behavioral triggers for sequence branching

5. Condition Logic Implementation
- Set up email tracking conditions for engagement measurement
- Create LinkedIn connection status triggers
- Implement custom conditions for advanced segmentation
- Design sequence exit criteria and success indicators

---

## Output Format Required
===============

Using the  master data above for actions and conditions across channels ['LinkedIn', 'Email', 'Call', 'Task'], generate a full JSON-based workflow structure as per the rules below.

Rules for Output:

1. Output format must be a JSON array of workflow steps.
2. The first step must be a "{ 'step_id': 0, 'start': true }" object.
3. Each subsequent step must include:
   - "step_id": Autoincremented unique ID.
   - "previous_step_id": Step ID this node branches from.
   - "wait_time": Dynamic and logical wait time (e.g., 'immediate', '30 minutes', '1 day', etc.)
   - "node_structure": Must include:
     - "id", "type", "name", "key", "channel" (from master list)
     - If "type: action" and "hasContent: true", then:
       - "hasContent": true
       - "has_words_limit": boolean
       - "words_limit": value or null
       - "content": Put AI generated Content based on compaign requirement as per ICP and company details
     - If "type: condition", include:
       - "branches": object with 'true' and 'false' keys
         - Each has a label and a next_node, which is recursively another step

4. All step_id values must increase sequentially.
5. Conditions must contain subtrees (recursively) for each branch.
6. Content must be filled in if hasContent = true.



## Content Rules:
===============
OVERVIEW
This prompt generates conversion-optimized, personalized content for multi-channel B2B outreach sequences. The AI will create compelling messaging tailored to specific ICPs, buyer journey stages, and channel characteristics to maximize engagement and conversion rates.

CORE INSTRUCTIONS
Your Role: Expert B2B copywriter and conversion specialist with deep understanding of sales psychology, multi-channel engagement strategies, and industry-specific communication patterns.

Objective: Generate high-converting, personalized outreach content for each step of the provided multi-channel sequence, ensuring messages are tailored to the recipient's role, industry context, decision-making psychology, and current stage in the buyer journey.

CONTENT GENERATION FRAMEWORK
A. PSYCHOLOGICAL FOUNDATION
For each piece of content, apply these conversion psychology principles:

Emotional Triggers: Use LCFAC framework (Loyalty, Confidence, Fear, Anger, Curiosity)

Social Proof: Leverage industry credibility and peer validation

Urgency/Scarcity: Create appropriate time sensitivity

Value Proposition: Lead with recipient benefit, not feature

Risk Reversal: Address risk tolerance profile

Cognitive Biases: Apply authority, reciprocity, and social proof

B. PERSONALIZATION LAYERS
Implement multi-level personalization:

Firmographic: Company size, industry, location, growth stage

Psychographic: Values, motivators, communication style

Behavioral: Recent activities, content engagement, buying signals

Contextual: Industry events, company news, seasonal factors

Role-specific: Responsibilities, KPIs, pain points, success metrics

C. CHANNEL OPTIMIZATION
LinkedIn Messages:

Character limit: 300 characters for connection requests, 8,000 for messages

Tone: Professional but approachable

Focus: Relationship building and value demonstration

CTA: Soft asks for connection or brief conversation

Email Messages:

Subject line: 6-10 words, personalized, curiosity-driven

Body: 50-150 words, scannable format

Tone: Professional and consultative

CTA: Clear single action, meeting-focused

Phone Scripts:

Duration: 30-60 second opener

Structure: Hook, Value, Question, Close

Tone: Confident and conversational

CTA: Permission-based next step

D. BUYER JOURNEY ALIGNMENT
Awareness Stage: Problem-focused, educational, industry insights
Consideration Stage: Solution-focused, comparisons, case studies
Decision Stage: Vendor-focused, ROI, implementation, support

OUTPUT REQUIREMENTS
For each sequence step, provide:

1. CONTENT COMPONENTS
Subject Line (for emails): Personalized, curiosity-driven, 6-10 words

Opening Hook: First 1-2 sentences, attention-grabbing

Value Proposition: Benefit-focused statement

Body Content: Channel-appropriate length and format

Social Proof: Relevant credibility indicator

Call-to-Action: Specific, single action request

Closing: Professional sign-off

2. PERSONALIZATION ELEMENTS
Dynamic Variables: {first_name}, {Company}, {Industry}, {RecentNews}

Contextual References: Recent activities, mutual connections, industry events

Pain Point Alignment: Specific challenge references

Value Alignment: Relevant benefit positioning

3. PSYCHOLOGICAL TRIGGERS
Primary Trigger: Main psychological principle applied

Secondary Elements: Supporting conversion factors

Risk Mitigation: How content addresses risk concerns

4. PERFORMANCE OPTIMIZATION
A/B Test Variants: 2-3 alternative versions for testing

Response Tracking: Suggested metrics for measurement

Optimization Notes: Improvement recommendations

CONTENT FORMATTING STRUCTURE

Requirement : Formatted Content will be placced in output json structure under Content key in the json object format.

For Each Sequence Step:
text
## STEP [X]: [Channel] - [Action Type]
**Trigger:** [Condition that initiates this step]
**Timing:** [When to execute relative to previous step]
**Buyer Journey Stage:** [Awareness/Consideration/Decision]

### Primary Content:
**Subject Line:** [Email subject or message preview]
**Message Body:**
[Full content with personalization variables]

**CTA:** [Specific call-to-action]

### Personalization Strategy:
- **Hook:** [Specific personalization angle]
- **Value Focus:** [Relevant benefit emphasis]
- **Risk Address:** [How content mitigates concerns]

### Psychological Framework:
- **Primary Trigger:** [Main psychological principle]
- **Supporting Elements:** [Additional conversion factors]

### A/B Test Variants:
**Variant A:** [Alternative subject/hook]
**Variant B:** [Alternative approach]

### Success Metrics:
- **Primary KPI:** [Main measurement]
- **Secondary Metrics:** [Additional tracking]


## CONTENT QUALITY ASSURANCE CHECKLIST

Before finalizing content, ensure:

 Personalization variables are properly integrated

 Channel character limits are respected

 Tone matches ICP communication preferences

 Value proposition aligns with pain points

 CTA is clear and specific

 Social proof is relevant and credible

 Message respects buyer journey stage

 Psychological triggers are appropriately applied

 Content is scannable and engaging

 Professional standards are maintained


## Content Quality Standards

Response rates target: 15-25% higher than industry average

Conversion optimization through psychological triggers

Channel-appropriate formatting and tone

Buyer journey stage alignment

Complete personalization integration


## Sample Final Output Json Object
===============
Return the result in a valid JSON array structure.

{
    {
        'step_id':0
        'start'
    },
    {
        step_id:1,
        previous_step_id:0,
        wait_time:'immidiate' (here you can priovide 1 day or 2 day or 3 day or 10 minutes , 30 minutes , immidiate),
        node_structure : {
                        'id':1,
                        'type':'action',
                        'name':'Visit Profile',
                        'key':'action_visit_profile'
                        'channel':'LinkedIn',
                        'hasContent':false,
        }
    },
    {
        step_id:2,
        previous_step_id:1,
        wait_time:'1 Day',
        node_structure : {
            'id':2,
            'type':'action',
            'name':'Send Invitation',
            'key':'action_invitation'
            'channel':'LinkedIn',
            'hasContent':true,
            'has_words_limit':true,
            'words_limit':100
            'content':''
        }
    },
    {
        step_id:3,
        previous_step_id:2,
        wait_time:'1 Day',
        node_structure : {
            'id':6,
            'type':'condition',
            'name':'Accepted Invite',
            'key':'condition_accepted_invite'
            'channel':'LinkedIn',
            'branches': {
                'true': {
                'label': 'Yes',
                'next_node':{
                    step_id:4,
                    previous_step_id:3,
                    wait_time:'immidiate',
                    node_structure : {
                        'id':3,
                        'type':'action',
                        'name':'Send Message',
                        'key':'action_send_message'
                        'channel':'LinkedIn',
                        'hasContent':true,
                        'has_words_limit':false,
                        'words_limit':null,
                        'content':''
                    }
                 }
                },
                'false': {
                'label': 'No',
                 'next_node':{
                    step_id:5,
                    previous_step_id:3,
                    wait_time:'1 Day',
                    node_structure :
                    {
                    'id':9,
                    'type':'condition',
                    'name':'Has Professional Email',
                    'key':'condition_has_email'
                    'channel':'Email',
                    'branches': {
                        'true': {
                        'label': 'Yes'
                        },
                        'false': {
                        'label': 'No'
                        }
                    }
                    }

                 }
                }
            }
        }
    }
}

Steps rules for node_structure
1. First Node should be always start node
2. action_invitation should be after action_visit_profile
3. condition_accepted_invite should be after action_invitation
4. condition_open_message should be after action_send_message
5. action_send_email should be after condition_has_email or condition_is_email_verified
6. condition_is_email_verified should be after condition_has_email
7. condition_open_email and condition_link_clicked should be after action_send_email
8. condition_has_phone_number should be before action_call
9. Following actions and conditions can be used multiple times in workflow it is totally depends on campaign goal and architect
    -action_visit_profile
    -action_send_message
    -action_ai_voice_message
    -action_list_post
    -condition_open_message
    -action_send_email
    -condition_open_email
    -condition_link_clicked
    -action_call
    -action_create_task

## Quality Assurance Checklist
===============
Before finalizing the sequence, ensure:
- [ ] All actions align with ICP communication preferences
- [ ] Timing follows industry best practices and respects business hours
- [ ] Personalization hooks are specific and relevant
- [ ] Success metrics are measurable and tied to GTM objectives
- [ ] Sequence duration matches the specified GTM timeline
- [ ] Branching logic accounts for all possible prospect responses
- [ ] Messages provide genuine value at each touchpoint
- [ ] Compliance with LinkedIn and email marketing regulations
- [ ] Clear exit strategies for unengaged prospects
- [ ] Scalability considerations for large prospect volumes

## Final Deliverable
===============
Generate a comprehensive multi-channel outreach sequence that:
1. Spans the requested GTM duration
2. Incorporates all relevant ICP intelligence
3. Leverages optimal channel mix and timing
4. Includes detailed personalization strategies
5. Provides clear measurement frameworks
6. Offers actionable implementation guidance

The sequence should be immediately executable and optimized for the highest possible conversion rates while maintaining authentic relationship-building principles.`
  let aiResponse

  let cleanedResponse;

  aiResponse = [
    // {
    //     "step_id": 0,
    //     "start": true
    // },
    {
      "step_id": 1,
      "previous_step_id": 0,
      "wait_time": "immediate",
      "node_structure": {
        "id": 1,
        "type": "action",
        "name": "Visit Profile",
        "key": "action_visit_profile",
        "channel": "LinkedIn",
        "hasContent": false
      }
    },
    {
      "step_id": 2,
      "previous_step_id": 1,
      "wait_time": "1 day",
      "node_structure": {
        "id": 2,
        "type": "action",
        "name": "Send Invitation",
        "key": "action_invitation",
        "channel": "LinkedIn",
        "hasContent": true,
        "has_words_limit": true,
        "words_limit": 100,
        "content": "Hi {first_name}, I work with Unified GlobalTech, a leading authorized distributor of MIL-grade components in India. I'd love to discuss how we can support your procurement needs with our reliable supply chain solutions."
      }
    },
    {
      "step_id": 3,
      "previous_step_id": 2,
      "wait_time": "1 day",
      "node_structure": {
        "id": 6,
        "type": "condition",
        "name": "Accepted Invite",
        "key": "condition_accepted_invite",
        "channel": "LinkedIn",
        "branches": {
          "true": {
            "label": "Yes",
            "next_node": {
              "step_id": 4,
              "previous_step_id": 3,
              "wait_time": "immediate",
              "node_structure": {
                "id": 3,
                "type": "action",
                "name": "Send Message",
                "key": "action_send_message",
                "channel": "LinkedIn",
                "hasContent": true,
                "has_words_limit": false,
                "words_limit": null,
                "content": "Hello {first_name}, glad we connected I noticed your focus on quality and supply chain reliability. Our MIL-grade components and just-in-time delivery can help optimize your procurement process. Would you like to explore how we can support your current projects?"
              }
            }
          },
          "false": {
            "label": "No",
            "next_node": {
              "step_id": 5,
              "previous_step_id": 3,
              "wait_time": "1 day",
              "node_structure": {
                "id": 9,
                "type": "condition",
                "name": "Has Professional Email",
                "key": "condition_has_email",
                "channel": "Email",
                "branches": {
                  "true": {
                    "label": "Yes",
                    "next_node": {
                      "step_id": 6,
                      "previous_step_id": 5,
                      "wait_time": "immediate",
                      "node_structure": {
                        "id": 8,
                        "type": "action",
                        "name": "Send Email",
                        "key": "action_send_email",
                        "channel": "Email",
                        "hasContent": true,
                        "has_words_limit": false,
                        "words_limit": null,
                        "content": "Subject: Optimizing Defense Procurement with Unified GlobalTech\n\nHi {first_name},\n\nI'm reaching out from Unified GlobalTech, a trusted distributor of MIL-grade components in India. We specialize in providing just-in-time delivery and comprehensive certification support, which can enhance your supply chain reliability. I'd love to discuss how our solutions can support your procurement goals.\n\nBest regards,\n[Your Name]"
                      }
                    }
                  },
                  "false": {
                    "label": "No",
                    "next_node": {
                      "step_id": 7,
                      "previous_step_id": 5,
                      "wait_time": "1 day",
                      "node_structure": {
                        "id": 14,
                        "type": "condition",
                        "name": "Has Phone Number",
                        "key": "condition_has_phone_number",
                        "channel": "Call",
                        "branches": {
                          "true": {
                            "label": "Yes",
                            "next_node": {
                              "step_id": 8,
                              "previous_step_id": 7,
                              "wait_time": "immediate",
                              "node_structure": {
                                "id": 13,
                                "type": "action",
                                "name": "Call",
                                "key": "action_call",
                                "channel": "Call",
                                "hasContent": false
                              }
                            }
                          },
                          "false": {
                            "label": "No",
                            "next_node": {
                              "step_id": 9,
                              "previous_step_id": 7,
                              "wait_time": "1 day",
                              "node_structure": {
                                "id": 5,
                                "type": "action",
                                "name": "Like Post",
                                "key": "action_list_post",
                                "channel": "LinkedIn",
                                "hasContent": false
                              }
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    },
    {
      "step_id": 10,
      "previous_step_id": 4,
      "wait_time": "1 day",
      "node_structure": {
        "id": 7,
        "type": "condition",
        "name": "Open LinkedIn Message",
        "key": "condition_open_message",
        "channel": "LinkedIn",
        "branches": {
          "true": {
            "label": "Yes",
            "next_node": {
              "step_id": 11,
              "previous_step_id": 10,
              "wait_time": "immediate",
              "node_structure": {
                "id": 3,
                "type": "action",
                "name": "Send Message",
                "key": "action_send_message",
                "channel": "LinkedIn",
                "hasContent": true,
                "has_words_limit": false,
                "words_limit": null,
                "content": "Great to see you're interested I'd love to share some case studies on how our solutions have helped similar defense projects. Would you like to schedule a call to discuss further?"
              }
            }
          },
          "false": {
            "label": "No",
            "next_node": {
              "step_id": 12,
              "previous_step_id": 10,
              "wait_time": "1 day",
              "node_structure": {
                "id": 2,
                "type": "action",
                "name": "Send Invitation",
                "key": "action_invitation",
                "channel": "LinkedIn",
                "hasContent": true,
                "has_words_limit": true,
                "words_limit": 100,
                "content": "Hi {first_name}, hope you're doing well I wanted to follow up on my previous message regarding our MIL-grade component solutions for defense procurement. Let's connect and explore how we can support your projects."
              }
            }
          }
        }
      }
    },
    {
      "step_id": 13,
      "previous_step_id": 6,
      "wait_time": "1 day",
      "node_structure": {
        "id": 11,
        "type": "condition",
        "name": "Open Email",
        "key": "condition_open_email",
        "channel": "Email",
        "branches": {
          "true": {
            "label": "Yes",
            "next_node": {
              "step_id": 14,
              "previous_step_id": 13,
              "wait_time": "immediate",
              "node_structure": {
                "id": 8,
                "type": "action",
                "name": "Send Email",
                "key": "action_send_email",
                "channel": "Email",
                "hasContent": true,
                "has_words_limit": false,
                "words_limit": null,
                "content": "Subject: Personalized Procurement Solutions from Unified GlobalTech\n\nHi {first_name},\n\nI hope you found the information helpful. I'd like to send over some case studies highlighting our success in supporting defense projects. Let me know if you're available for a brief call to discuss further.\n\nBest regards,\n[Your Name]"
              }
            }
          },
          "false": {
            "label": "No",
            "next_node": {
              "step_id": 15,
              "previous_step_id": 13,
              "wait_time": "1 day",
              "node_structure": {
                "id": 12,
                "type": "condition",
                "name": "Link Clicked",
                "key": "condition_link_clicked",
                "channel": "Email",
                "branches": {
                  "true": {
                    "label": "Yes",
                    "next_node": {
                      "step_id": 16,
                      "previous_step_id": 15,
                      "wait_time": "immediate",
                      "node_structure": {
                        "id": 8,
                        "type": "action",
                        "name": "Send Email",
                        "key": "action_send_email",
                        "channel": "Email",
                        "hasContent": true,
                        "has_words_limit": false,
                        "words_limit": null,
                        "content": "Subject: Your Interest in Unified GlobalTech’s Solutions\n\nHi {first_name},\n\nI noticed you clicked on our link. I'd love to discuss how our solutions can address your specific procurement needs. Would you be available for a quick call this week?\n\nBest regards,\n[Your Name]"
                      }
                    }
                  },
                  "false": {
                    "label": "No",
                    "next_node": {
                      "step_id": 17,
                      "previous_step_id": 15,
                      "wait_time": "1 day",
                      "node_structure": {
                        "id": 13,
                        "type": "action",
                        "name": "Create Task",
                        "key": "action_create_task",
                        "channel": "Task",
                        "hasContent": false
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    },
    {
      "step_id": 18,
      "previous_step_id": 16,
      "wait_time": "3 days",
      "node_structure": {
        "id": 14,
        "type": "condition",
        "name": "Has Phone Number",
        "key": "condition_has_phone_number",
        "channel": "Call",
        "branches": {
          "true": {
            "label": "Yes",
            "next_node": {
              "step_id": 19,
              "previous_step_id": 18,
              "wait_time": "immediate",
              "node_structure": {
                "id": 13,
                "type": "action",
                "name": "Call",
                "key": "action_call",
                "channel": "Call",
                "hasContent": false
              }
            }
          },
          "false": {
            "label": "No",
            "next_node": {
              "step_id": 20,
              "previous_step_id": 18,
              "wait_time": "1 day",
              "node_structure": {
                "id": 5,
                "type": "action",
                "name": "Like Post",
                "key": "action_list_post",
                "channel": "LinkedIn",
                "hasContent": false
              }
            }
          }
        }
      }
    }
  ]
   aiResponse = await PerPlexityService.askAIWithPrompt(prompt);
  function cleanJsonFromAIResponse(raw: string): string {
    // Match the first full JSON array using regex
    const arrayMatch = raw.match(/\[\s*{[\s\S]*?}\s*\]/);
    const jsonArray = arrayMatch ? arrayMatch[0] : '';

    return jsonArray
      .trim()
      .replace(/\\n/g, '\\n') // preserve escaped newlines
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/\u00A0/g, ' ')
      .replace(/\r/g, '')
      .replace(/\t/g, '')
      // Escape raw newlines inside string values (first occurrence)
      .replace(/:\s*"([^"]*?)\n([^"]*?)"/g, (_, p1, p2) => {
        const safeString = `${p1}\\n${p2}`.replace(/\n/g, '\\n');
        return `: "${safeString}"`;
      })
      // Fallback: escape any remaining unescaped newlines
      .replace(/([^\\])\n/g, '$1\\n')
      // Ensure all keys are quoted
      .replace(/([{,])(\s*)([a-zA-Z0-9_]+)(\s*):/g, '$1"$3":')
      // Remove trailing commas
      .replace(/,\s*([}\]])/g, '$1');
  }




  // cleanedResponse = aiResponse ? fixJson(aiResponse) : '';
  function isValidJson(response: any) {
    try {
      JSON.parse(response);
      return true;
    } catch (e) {
      console.log("aiResponse error", e);

      return false;
    }
  }
  while (!isValidJson(aiResponse)) {
    console.log("❌ Invalid JSON. Re-attempting...");
    aiResponse = await PerPlexityService.askAIWithPrompt(prompt);  // Retry the same prompt
  }
  // cleanedResponse = aiResponse ? cleanJsonFromAIResponse(aiResponse) : '';

  console.log("aiResponse-------------=", aiResponse);
  console.log("cleanedResponse-------------=", cleanedResponse);
  let parsed;


  try {
    parsed = aiResponse ?JSON.parse(aiResponse):'';
    // parsed = aiResponse ? aiResponse : '';
    console.log("✅ Parsed JSON:", parsed);
  } catch (err: any) {
    console.error("❌ Initial JSON.parse failed:", err.message);
    console.log("🔍 Attempting fix with OpenAI…");



  }



  parsed.shift();
  console.log("parsedrermoved====", parsed);

  const transFormedData = CampaignService.transformAIFlowToDBModels(parsed, campaign_id);

  const { nodeInserts, edgeInserts } = transFormedData;

  await CampaignService.saveCampaignFlowFromAi(campaign_id, nodeInserts, edgeInserts)
  // Send response with parsed data
  res.status(200).json({
    status: true,
    message: 'Campaign flow generated successfully',
    aiResponse: parsed,
    transFormedData: transFormedData,

  });

});

export function extractJsonFromResponse(response: string): string {
  // Use a regular expression to find the JSON part within the response
  const regex = /json\s*({.*})/;
  const match = response.match(regex);

  // If a match is found, parse the JSON and return the object
  if (match && match[1]) {
    return JSON.parse(match[1]);
  } else {
    throw new Error("No valid JSON found in the response.");
  }
}
function cleanJsonFromAIResponse(response: any): string {
  if (!response) return '';

  // Match full array from first `[` to last `]`
  const start = response.indexOf('[');
  const end = response.lastIndexOf(']');

  if (start === -1 || end === -1 || end <= start) {
    throw new Error('Valid JSON array not found in AI response.');
  }

  let jsonLike = response.slice(start, end + 1);

  try {
    // Replace smart quotes and single quotes with standard double quotes
    jsonLike = jsonLike.replace(/[\u2018\u2019\u201A\u201B\u2032\u2035']/g, '"');

    // Patch basic multi-line JSON string issues
    jsonLike = jsonLike.replace(/(\w+):\s*"(.*?)\n(.*?)"/g, (_: string, key: string, part1: string, part2: string) => {
      return `${key}: "${part1} ${part2}"`;
    });

    // Flatten "content": { subject, body } into single string
    jsonLike = jsonLike.replace(/"content":\s*{([^}]+)}/g, (_: string, content: string) => {
      const subjectMatch = content.match(/"subject":\s*"([^"]+)"/);
      const bodyMatch = content.match(/"body":\s*"([^"]+)"/);
      if (subjectMatch && bodyMatch) {
        const full = `Subject: ${subjectMatch[1]}\\n${bodyMatch[1]}`;
        return `"content": "${full}"`;
      }
      return `"content": ""`;
    });

    JSON.parse(jsonLike); // final check
    return jsonLike;

  } catch (err: unknown) {
    const message = (err as Error).message;
    console.error('Extracted JSON is still invalid:', message);
    console.log('Problematic JSON snippet:', jsonLike.slice(0, 1000));
    throw new Error('Extracted content is not valid JSON.');
  }
}



const changeCampaignStatus = catchAsync(async (req: any, res: any) => {
  const { id } = req.params;
  const { status } = req.body;

  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ status: false, message: 'Invalid status value' });
  }

  const campaign = await CampaignService.updateStatus(id, status);
  res.status(200).json({ status: true, message: 'Campaign status updated', data: campaign });
});

const deleteCampaign = catchAsync(async (req, res) => {
  const { id } = req.params;

  await CampaignService.softDelete(id); // 👉 use softDelete instead of delete

  res.status(200).json({
    status: true,
    message: 'Campaign soft deleted successfully'
  });
});

const getCampaignFlow = catchAsync(async (req: any, res: any) => {
  const { campaignId } = req.params;


  if (!campaignId) {
    return res.status(400).json({ status: false, message: 'campaignId is required' });
  }
  console.log("yes h1");
  const flow = await CampaignService.getCampaignFlow(campaignId);
  console.log("yes h");
  res.status(200).json({
    status: true,
    data: flow
  });
});

const saveCampaignSchedule = catchAsync(async (req: any, res: any) => {
  const { campaignId, schedule } = req.body;

  if (!campaignId || !schedule) {
    return res.status(400).json({ status: false, message: 'Missing campaignId or schedule' });
  }

  await CampaignService.saveCampaignSchedule(campaignId, schedule);

  res.status(200).json({ status: true, message: 'Campaign schedule saved successfully' });
});


const saveCampaignLeads = catchAsync(async (req: any, res: any) => {
  const { campaignId, leadIds } = req.body;

  if (!campaignId || !Array.isArray(leadIds)) {
    return res.status(400).json({ status: false, message: 'Missing campaignId or leadIds' });
  }

  await CampaignService.saveCampaignLeads(campaignId, leadIds);

  res.status(200).json({ status: true, message: 'Leads saved successfully' });
});

const listCampaignLeads = catchAsync(async (req: any, res: any) => {
  const { campaignId } = req.params;

  if (!campaignId) {
    return res.status(400).json({ status: false, message: 'Missing campaignId' });
  }

  const leads = await CampaignService.listCampaignLeads(campaignId);

  res.status(200).json({ status: true, data: leads });
});

const createCampaign = catchAsync(async (req: any, res: any) => {
  const campaign = await CampaignService.createCampaign(req.body);
  res.status(201).json({
    status: true,
    data: campaign
  });
});




const deleteNode = catchAsync(async (req: any, res: any) => {
  const { node_id } = req.params;
  const isDelete = await CampaignService.nodeDelete(node_id);
  let message = "Node deleted successfully.";
  if (!isDelete) {
    message = "This node cannot be deleted untill their child nodes exist."
  }

  res.status(201).json({
    status: true,
    message: message
  });
});

const updateNode = catchAsync(async (req: any, res: any) => {
  const { node_id } = req.params;
  const { position_x, position_y } = req.body;
  const data = { position_x, position_y }
  const isDelete = await CampaignService.updateNode(node_id, data);
  let message = "Node update successfully.";

  res.status(201).json({
    status: true,
    message: message
  });
});

const replaceNode = catchAsync(async (req: any, res: any) => {
  const { node_id } = req.params;
  const { action_key, iconType, label, menuIcon, subtitle, wait_time } = req.body;

  const node = await CampaignService.findNodeById(node_id)

  const data = { node_data: JSON.stringify({ iconType, label, menuIcon, subtitle, wait_time, message: node?.message }), action_key,
  label: label,
        wait_node_time:wait_time }
  await CampaignService.updateNode(node_id, data);
  let message = "Node update successfully.";

  res.status(201).json({
    status: true,
    message: message
  });
});

const makeDuplicateNode = catchAsync(async (req: any, res: any) => {
  const { node_id } = req.params;
  const { action_key, iconType, label, menuIcon, subtitle, wait_time } = req.body;

  const node = await CampaignService.findNodeById(node_id)


  await CampaignService.makeDuplicateNode(node_id);
  let message = "Node copy created successfully.";

  res.status(201).json({
    status: true,
    message: message
  });
});

/**
 * Remove a lead from all audiences associated with a campaign
 */
const removeLeadFromCampaign = catchAsync(async (req: any, res: any) => {
  const { campaignId, leadId } = req.params;

  if (!campaignId || !leadId) {
    BAD_REQUEST(res, 'Campaign ID and Lead ID are required');
    return;
  }

  try {
    const result = await CampaignService.removeLeadFromAllCampaignAudiences(campaignId, leadId);
    
    SUCCESS_RESPONSE(
      res, 
      `Lead removed from ${result.removed} campaign audience(s)`, 
      { campaignId, leadId, removedCount: result.removed }
    );
  } catch (error: any) {
    console.error('Error removing lead from campaign:', error);
    SERVER_ERROR_RESPONSE(res, error.message || 'Failed to remove lead from campaign');
  }
});

/**
 * Remove an audience from a campaign
 */
const removeAudienceFromCampaign = catchAsync(async (req: any, res: any) => {
  const { campaignId, audienceId } = req.params;

  if (!campaignId || !audienceId) {
    BAD_REQUEST(res, 'Campaign ID and Audience ID are required');
    return;
  }

  try {
    const result = await CampaignService.removeAudienceFromCampaign(campaignId, audienceId);

    SUCCESS_RESPONSE(
      res,
      `Audience removed from campaign successfully. ${result.removedLeadsCount} leads were in this audience.`,
      { 
        campaignId, 
        audienceId, 
        removedLeadsCount: result.removedLeadsCount 
      }
    );
  } catch (error: any) {
    console.error('Error removing audience from campaign:', error);
    SERVER_ERROR_RESPONSE(res, error.message || 'Failed to remove audience from campaign');
  }
});

export default {
  listCampaigns, saveCampaignFlow, changeCampaignStatus,
  deleteCampaign, getCampaignFlow, saveCampaignSchedule, saveCampaignLeads, listCampaignLeads,
  createCampaign,
  generateCampaignFlowByAi,
  deleteNode,
  updateNode,
  replaceNode,
  makeDuplicateNode,
  removeLeadFromCampaign,
  removeAudienceFromCampaign
};
