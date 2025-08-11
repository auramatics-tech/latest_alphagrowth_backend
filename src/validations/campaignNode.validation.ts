import Joi from 'joi';

const updateCampaignNodeMessage = {
  body: Joi.object().keys({
    audio_file: Joi.string().allow(null, ''), // Allow null or empty string
    node_id: Joi.string().required(), // Expect node_id in the body
    data: Joi.object().keys({
      subject: Joi.string().allow(null, ''),
      cc: Joi.string().allow(null, ''),
      bcc: Joi.string().allow(null, ''),
      message: Joi.string().allow(null, '').required(), // Message content is required within the JSON object
      alternate_message: Joi.string().allow(null, ''),
    }).required(), // The data object itself is required
  }),
};

const listCampaignNodes = {
  query: Joi.object().keys({
    campaignId: Joi.string(), // Allow filtering by campaign ID
    nodeType: Joi.string(), // Allow filtering by node type
    nodeId: Joi.string(), // Allow filtering by CampaignNodes ID
  }),
};

const getCampaignNodeMessageById = {
  params: Joi.object().keys({
    id: Joi.string().required(), // Validate the ID from the URL path
  }),
};

export default {
  updateCampaignNodeMessage,
  listCampaignNodes,
  getCampaignNodeMessageById,
};
