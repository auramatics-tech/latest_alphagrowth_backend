import httpStatus from 'http-status';
import type { NextFunction, Request, Response } from 'express';
import Joi from 'joi';

import pick from '../utils/pick';
import { log } from 'console';

const validate = (schema: object) => (req: Request, res: Response, next: NextFunction) => {


  const validSchema = pick(schema, ['params', 'query', 'body']);
  const obj = pick(req, Object.keys(validSchema));
  const { value, error } = Joi.compile(validSchema)
    .prefs({ errors: { label: 'key' }, abortEarly: false })
    .validate(obj);
  if (error != null) {
    const errorMessage = error.details[0].message;
    const errors = error.details.map((e) => ({
      message: e.message.replace(/['"]/g, ''),
      payload_from: e.path[0],
      input_field: e.path[1],
      value: e?.context?.value
    }));
    res.status(httpStatus.BAD_REQUEST).send({
      data: {},
      error: {
        code: '400',
        message: errorMessage ? errorMessage.replace(/"/g, '') : 'Missing/Invalid Payload'
      },
      errors
    });
    return;
  }
  Object.assign(req, value);
  return next();
};

export default validate;
