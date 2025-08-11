import Joi from 'joi';

export const createLinkedInConnectionSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required(),
  location: Joi.string().required(),
  identity_id: Joi.string().uuid().required()
}); 