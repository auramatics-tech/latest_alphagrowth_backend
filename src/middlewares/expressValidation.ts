// middlewares/validateRequest.ts
import { Request, Response, NextFunction } from 'express';
import { validationResult } from 'express-validator';
import { BAD_REQUEST } from '../apiResponse';

const validateRequest = (req: Request, res: Response, next: NextFunction) => {
  const errors:any = validationResult(req);
  console.log("p-----",errors);

  if (!errors.isEmpty()) {
    BAD_REQUEST(res,"Bad Request", errors.array() )
    return
  }
  next();
};

export default validateRequest;
