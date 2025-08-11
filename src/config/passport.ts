// import prisma from '../client';
import { type VerifyCallback, Strategy as JwtStrategy, ExtractJwt } from 'passport-jwt';

import config from './config';
// import { TokenType } from '@prisma/client';

const jwtOptions = {
  secretOrKey: config.jwt.secret,
  jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken()
};

const jwtVerify: VerifyCallback = (payload, done): void => {
  try {
    // Uncomment and implement JWT verification when ready
    done(null, false);
  } catch (error) {
    done(error, false);
  }
};

export const jwtStrategy = new JwtStrategy(jwtOptions, jwtVerify);
