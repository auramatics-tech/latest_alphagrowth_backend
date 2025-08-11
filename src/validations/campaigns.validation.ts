import Joi from 'joi';

const createIdentity = {
  body: Joi.object().keys({
    type: Joi.string().required()
  })
};

const createCampaign = {
  body: Joi.object().keys({
    gtmId: Joi.string().required(),
    userId: Joi.string().required(),
    name: Joi.string().required(),
    gtm_name: Joi.string().required(),
    objective: Joi.string().required(),
    success_metric: Joi.string().required(),
    target: Joi.number().required(),
    audience: Joi.string().required(),
    pain_point: Joi.string().required(),
    value_prop: Joi.string().required()
  })
};

const updateNode = {
  body: Joi.object().keys({
    userId: Joi.string().required(),
    position_x: Joi.number().required(),
    position_y: Joi.number().required(),

  })
};
const replaceNode = {
  body: Joi.object().keys({
    action_key: Joi.string().required(),
    userId: Joi.string().required(),
    iconType: Joi.string().required(),
    label: Joi.string().required(),
    menuIcon: Joi.string().required(),
    subtitle: Joi.string().required(),
    wait_time: Joi.number().required()

  })
};

export default {
  createIdentity,
  createCampaign,
  updateNode,
  replaceNode
};
