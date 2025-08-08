import dotenv from 'dotenv';
import path from 'path';
import Joi from 'joi';

dotenv.config({ path: path.join(process.cwd(), '.env') });

interface EnvVars {
  NODE_ENV: 'production' | 'development' | 'test';
  PORT: number;
  JWT_SECRET: string;
  JWT_PUBLIC: string;
  JWT_ACCESS_EXPIRATION_MINUTES: number;
  JWT_REFRESH_EXPIRATION_DAYS: number;
  JWT_RESET_PASSWORD_EXPIRATION_MINUTES: number;
  JWT_VERIFY_EMAIL_EXPIRATION_MINUTES: number;
  JWT_ISSUER: string;
}

const envVarsSchema = Joi.object()
  .keys({
    NODE_ENV: Joi.string().valid('production', 'development', 'test').required(),
    PORT: Joi.number().default(3000),
    JWT_SECRET: Joi.string().required().description('JWT secret key'),
    JWT_ACCESS_EXPIRATION_MINUTES: Joi.number()
      .default(30)
      .description('minutes after which access tokens expire'),
    JWT_REFRESH_EXPIRATION_DAYS: Joi.number()
      .default(30)
      .description('days after which refresh tokens expire'),
    JWT_RESET_PASSWORD_EXPIRATION_MINUTES: Joi.number()
      .default(10)
      .description('minutes after which reset password token expires'),
    JWT_VERIFY_EMAIL_EXPIRATION_MINUTES: Joi.number()
      .default(10)
      .description('minutes after which verify email token expires'),
    SUBSCRIPTION_KEY: Joi.string().description('for accessing webhooks'),
    RAZORPAY_KEY: Joi.string().description('RazorPay Access Key'),
    RAZORPAY_SECRET_KEY: Joi.string().description('RazorPay Secret Key'),
    RAZORPAY_MERCHANT_ID: Joi.string().description('RazorPay Merchant ID')
  })
  .unknown();

const { value: envVars, error } = envVarsSchema
  .prefs({ errors: { label: 'key' } })
  .validate(process.env) as { value: EnvVars; error: Joi.ValidationError | undefined };
if (error !== undefined) {
  throw new Error(`Config validation error: ${error.message}`);
}

const config = {
  env: envVars.NODE_ENV,
  port: 7001,
  jwt: {
    secret: envVars.JWT_SECRET,
    JWT_PUBLIC: envVars.JWT_PUBLIC,
    JWT_ISSUER: 'http://localhost:8000',
    accessExpirationMinutes: 3000,
    refreshExpirationDays: 30,
    resetPasswordExpirationMinutes: 10,
    verifyEmailExpirationMinutes: 10
  },
} as const;

export default config;
