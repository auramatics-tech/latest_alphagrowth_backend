import axios from 'axios';
import logger from '../config/logger';
import { log } from 'console';

interface OpenAIResponse {
  choices: Array<{
    message: {
      content: string;
    };
  }>;
}

const askAIWithPrompt = async (prompt: string): Promise<string | null> => {
  try {
    console.log("123");

    const apiKey = `${process.env.PERPLEXITY_API_KEY}`;
    if (!apiKey) {
      logger.error('OpenAI API key not found in environment variables');
      return null;
    }

    const response = await axios.post<OpenAIResponse>(
      'https://api.perplexity.ai/chat/completions',
      {
        model: 'sonar',
        messages: [
          {
            role: 'system',
            content: "Be precise and concise."

          },
          {
            role: "user",
            content : prompt
          }
        ]
      },
      {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
      }
    );
console.log("response-----er",response);

    if (response.data.choices && response.data.choices.length > 0) {
console.log("response.data.choices[0].message.content---",response.data.choices[0].message.content);

      return response.data.choices[0].message.content.trim();
    }
console.log("kkk");

    return null;
  } catch (error) {
    console.log("error---",error);

    logger.error('OpenAI API Error:', error);
    return null;
  }
};

const generateICPDetails = async (business: any, icpTitle: string,partOnePrompt:string): Promise<string | null> => {

  const productService = business.keyProductsOrServices.map((p: { name: string }) => p.name).join(', ');


  // const prompt = `${partOnePrompt}

  //         Based on the company profile above, generate one distinct Ideal Customer Profile (ICP) suggestions. For ICP, provide the following information in a structured format. Be specific and provide realistic examples where possible.
  //         **Output Format (Provide exactly 1 ICPs in this JSON array format):**
           const prompt = `${partOnePrompt}
          Based on the company profile above, generate one distinct Ideal Customer Profile (ICP) in this exact JSON array format.

Only return the JSON array as output. Do not include any explanation, markdown formatting (like \`\`\`json), or surrounding text.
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


  return await askAIWithPrompt(prompt);
};

const PerPlexityService = {
  askAIWithPrompt,
generateICPDetails
};

export default PerPlexityService;
