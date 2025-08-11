import jwt from 'jsonwebtoken';
import config from '../config/config';
import logger from '../config/logger';

interface JwtPayload {
  userId: string;
}

export const getUserFromJwt = (token: string): string | null => {
  try {
    const decoded = jwt.verify(token, config.jwt.secret);

    if (typeof decoded === 'object' && 'userId' in decoded) {
      return (decoded as JwtPayload).userId;
    }

    return null;
  } catch (err) {
    logger.error("JWT Verification Error:", (err as Error).message);
    return null;
  }
};

export const generateJwtToken = (userId: string): string => {
  return jwt.sign({ userId }, config.jwt.secret, {
    expiresIn: `${config.jwt.accessExpirationMinutes}m`,
  });
};

export const verifyJwtToken = (token: string): JwtPayload | null => {
  try {
    const decoded = jwt.verify(token, config.jwt.secret);
    return decoded as JwtPayload;
  } catch (err) {
    logger.error("JWT Verification Error:", (err as Error).message);
    return null;
  }
};

const JwtHelper = {
  getUserFromJwt,
  generateJwtToken,
  verifyJwtToken,
};

export default JwtHelper;
