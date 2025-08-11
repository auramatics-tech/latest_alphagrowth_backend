import { Request, Response, NextFunction } from 'express';
import { getUserFromJwt } from '../utils/jwtHelper';
import ApiError from '../utils/ApiError';
import httpStatus from 'http-status';
import catchAsync from '../utils/catchAsync';

// Extend the Express Request type to include `userId`
interface AuthRequest extends Request {
  userId?: string;
}

const authenticateToken = catchAsync(async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  // Extract token from Authorization header
  const rawToken = req.headers['login-jwt'] || req.headers['authorization'];
  let token: string | undefined;

  if (typeof rawToken === 'string') {
    // Handle both "Bearer token" and direct token formats
    token = rawToken.startsWith('Bearer ') ? rawToken.split(' ')[1] : rawToken;
  }

  // If token is not present, return 401 response
  if (!token) {
    throw new ApiError(httpStatus.UNAUTHORIZED, 'Token missing or invalid');
  }

  const userId = getUserFromJwt(token);

  if (!userId) {
    throw new ApiError(httpStatus.UNAUTHORIZED, 'Account session is completed please login again');
  }

  // Ensure req.body exists before assigning userId
  if (!req.body) {
    req.body = {};
  }
  req.body.userId = userId;
  req.userId = userId;

  next();
});

const optionalAuth = catchAsync(async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  const rawToken = req.headers['login-jwt'] || req.headers['authorization'];
  let token: string | undefined;

  if (typeof rawToken === 'string') {
    token = rawToken.startsWith('Bearer ') ? rawToken.split(' ')[1] : rawToken;
  }

  if (token) {
    const userId = getUserFromJwt(token);
    if (userId) {
      if (!req.body) {
        req.body = {};
      }
      req.body.userId = userId;
      req.userId = userId;
    }
  }

  next();
});

export { authenticateToken, optionalAuth };
export default { authenticateToken, optionalAuth };
