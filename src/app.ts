import express from 'express';
import helmet from 'helmet';
import compression from 'compression';
import cors from 'cors';
import path from 'path';
 
// import passport from 'passport';
import httpStatus from 'http-status';

import config from './config/config';
 
import logger from './config/logger';

import { authLimiter } from './middlewares/rateLimiter';
// import pubroutes from './routes/pub';
 
import { inspect } from 'util';
import { Request, Response } from 'express';

 
const app = express();

 

 

 

// set security HTTP headers
app.use(
  helmet({
    frameguard: { action: 'deny' }
  })
);
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

console.log(" config.env-", config.env);

// Enable CORS - configure for your frontend URL or '*' for all origins
app.use(cors({
  origin: config.env === 'production' ? 'http://localhost:5173' : '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  credentials: true, // set true if you use cookies or auth headers
}));
// Dynamic CORS handling
app.use((req, res, next) => {
  // Allow open access to tracking pixel route
  if (req.path.startsWith('/pub/v1/campaigns/update-email-open')) {
    return cors({ origin: '*', methods: ['GET'] })(req, res, next);
  }

  // Restrict other routes in production
  const allowedOrigins = config.env === 'production'
    ? ['http://localhost:5173'] // replace with your real frontend domain
    : '*';

  return cors({
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    credentials: true
  })(req, res, next);
});


// parse json request body
app.use(express.json({ limit: '10mb' }));

// parse urlencoded request body
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// sanitize request data


// gzip compression
app.use(compression());

app.get('/v1/health-check', (req, res) => {
  res.status(200).send('OK');
});

// limit repeated failed requests to auth endpoints
if (config.env === 'production') {
  app.use('/v1/auth', authLimiter);
}
 

 
// public routes
// app.use('/pub/v1', pubroutes);

// Temporary route to log unexpected paths
// app.use('*', (req, res, next) => {
//   logger.warn(`Unhandled path: ${req.method} ${req.originalUrl}`);
//   next(); // Continue to the 404 handler
// });

// app.use((req, res, next) => {
//   next(new ApiError(httpStatus.NOT_FOUND, 'Not found'));
// });

// Handle body parser errors
app.use((error: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (error instanceof SyntaxError && 'body' in error) {
    logger.error('Body parser error:', error.message);
    res.status(400).json({
      success: false,
      error: 'Invalid JSON format',
      message: error.message,
      timestamp: new Date().toISOString()
    });
    return;
  }
  if (error.type === 'entity.too.large') {
    logger.error('Request entity too large:', error.message);
    res.status(413).json({
      success: false,
      error: 'Request entity too large',
      message: 'Request payload exceeds the maximum allowed size of 10MB',
      timestamp: new Date().toISOString()
    });
    return;
  }
  next(error);
});

// convert error to ApiError, if needed
// app.use(errorConverter);

// handle error
// app.use(errorHandler);

export default app;
