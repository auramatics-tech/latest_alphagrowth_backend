import type { RequestHandler } from 'express';
import type { Request, Response, NextFunction } from 'express-serve-static-core';

export type CustomParamsDictionary = Record<string, any>;

const catchAsync =
  (fn: RequestHandler<CustomParamsDictionary>) =>
  (req: Request<CustomParamsDictionary, any, any, any>, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch((err) => next(err));
  };

export default catchAsync;