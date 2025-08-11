import Joi from 'joi';

const createIdentity = {
  body: Joi.object().keys({
    type: Joi.string().required()
  })
};

const addIdentity = {
  body: Joi.object().keys({

    name: Joi.string().required(),
    image: Joi.string(),
    company_name: Joi.string().required(),
    email: Joi.string().email().required(), // Correct email validation
 userId :Joi.string().required(),
  })
};

export default {
  createIdentity,
  addIdentity
};
