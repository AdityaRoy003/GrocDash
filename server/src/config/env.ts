import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const isProd = process.env.NODE_ENV === 'production';

const DEFAULT_ACCESS_SECRET = 'grocdash-dev-access-secret-min-32-chars-change-me';
const DEFAULT_REFRESH_SECRET = 'grocdash-dev-refresh-secret-min-32-chars-change-me';
const DEFAULT_WEBHOOK_SECRET = 'grocdash-dev-webhook-secret';

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  isProd,
  PORT: Number(process.env.PORT || 5000),
  API_PREFIX: process.env.API_PREFIX || '/api/v1',
  // Fail-closed in production: DEMO_MODE defaults to false unless explicitly enabled
  DEMO_MODE: isProd ? process.env.DEMO_MODE === 'true' : process.env.DEMO_MODE !== 'false',
  CLIENT_URLS: (process.env.CLIENT_URLS || 'http://localhost:5173,http://localhost:5174,http://localhost:5175,http://localhost:5176')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/grocdash',
  REDIS_URL: process.env.REDIS_URL || '',
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || DEFAULT_ACCESS_SECRET,
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || DEFAULT_REFRESH_SECRET,
  JWT_ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  COOKIE_SECURE: isProd ? process.env.COOKIE_SECURE !== 'false' : process.env.COOKIE_SECURE === 'true',
  RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID || '',
  RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET || '',
  RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET || DEFAULT_WEBHOOK_SECRET,
  AI_PROVIDER: (process.env.AI_PROVIDER || 'gemini') as 'gemini' | 'openai',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',
  OPENAI_MODEL: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY || '',
  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME || '',
  DEFAULT_CITY: process.env.DEFAULT_CITY || 'Bengaluru',
  STOCK_RESERVATION_MINUTES: Number(process.env.STOCK_RESERVATION_MINUTES || 10),
};

// Fail fast in production if insecure default/short cryptographic secrets are configured
if (isProd) {
  if (!process.env.JWT_ACCESS_SECRET || env.JWT_ACCESS_SECRET === DEFAULT_ACCESS_SECRET || env.JWT_ACCESS_SECRET.length < 32) {
    throw new Error('SECURITY FATAL: JWT_ACCESS_SECRET must be set to a strong unique secret (>= 32 chars) in production.');
  }
  if (!process.env.JWT_REFRESH_SECRET || env.JWT_REFRESH_SECRET === DEFAULT_REFRESH_SECRET || env.JWT_REFRESH_SECRET.length < 32) {
    throw new Error('SECURITY FATAL: JWT_REFRESH_SECRET must be set to a strong unique secret (>= 32 chars) in production.');
  }
  if (!process.env.RAZORPAY_WEBHOOK_SECRET || env.RAZORPAY_WEBHOOK_SECRET === DEFAULT_WEBHOOK_SECRET) {
    throw new Error('SECURITY FATAL: RAZORPAY_WEBHOOK_SECRET must be set to a strong secret in production.');
  }
}
