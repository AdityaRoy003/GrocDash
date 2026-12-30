import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler, noSqlSanitizer } from './middleware/validate.js';
import authRoutes from './modules/auth.routes.js';
import catalogRoutes from './modules/catalog.routes.js';
import cartRoutes from './modules/cart.routes.js';
import orderRoutes from './modules/order.routes.js';
import storeRoutes from './modules/store.routes.js';
import deliveryRoutes from './modules/delivery.routes.js';
import adminRoutes from './modules/admin.routes.js';
import featuresRoutes from './modules/features.routes.js';
import ecosystemRoutes from './modules/ecosystem.routes.js';
import intelligenceRoutes from './modules/intelligence.routes.js';
import enterpriseRoutes from './modules/enterprise.routes.js';
import { publicRecruitmentRouter, adminRecruitmentRouter } from './modules/recruitment.routes.js';
import { isLiveRazorpayConfigured } from './services/payment.service.js';
import { requestTelemetryMiddleware } from './services/observability.service.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
      frameguard: { action: 'deny' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      hsts: env.isProd ? { maxAge: 31536000, includeSubDomains: true } : false,
    })
  );

  // Additional hardening headers & prevent caching of sensitive auth/admin JSON responses
  app.use((req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(), payment=(), usb=(), interest-cohort=()');
    if (req.path.startsWith(`${env.API_PREFIX}/auth`) || req.path.startsWith(`${env.API_PREFIX}/admin`)) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
    }
    next();
  });

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (env.CLIENT_URLS.includes(origin)) return callback(null, true);
        // Never allow wildcard *.vercel.app or localhost origins in production!
        if (!env.isProd && (origin.endsWith('.vercel.app') || /^http:\/\/localhost:\d+$/.test(origin))) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(
    express.json({
      limit: '2mb',
      verify: (req: any, _res, buf) => {
        req.rawBody = buf.toString('utf8');
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(cookieParser());
  app.use(noSqlSanitizer);
  app.use(requestTelemetryMiddleware);

  if (env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
    const limiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 600,
      standardHeaders: true,
      legacyHeaders: false,
    });
    const authLimiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 60,
      standardHeaders: true,
      legacyHeaders: false,
      message: { success: false, message: 'Too many authentication attempts. Please try again shortly.' },
    });
    const strictCredentialLimiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 20,
      standardHeaders: true,
      legacyHeaders: false,
      message: { success: false, message: 'Too many attempts. Please wait 15 minutes before trying again.' },
    });
    app.use(env.API_PREFIX, limiter);
    app.use(`${env.API_PREFIX}/auth`, authLimiter);
    app.use(`${env.API_PREFIX}/auth/login`, strictCredentialLimiter);
    app.use(`${env.API_PREFIX}/auth/otp`, strictCredentialLimiter);
    app.use(`${env.API_PREFIX}/auth/forgot-password`, strictCredentialLimiter);
    app.use(`${env.API_PREFIX}/auth/reset-password`, strictCredentialLimiter);
  }

  // Health & integration status endpoint (transparent about demo vs live adapters)
  app.get(`${env.API_PREFIX}/health`, (_req, res) => {
    res.json({
      success: true,
      data: {
        status: 'ok',
        service: 'grocdash-api',
        version: '1.0.0',
        environment: env.NODE_ENV,
        demoMode: env.DEMO_MODE,
        integrations: {
          payments: isLiveRazorpayConfigured() ? 'razorpay-live' : 'demo-gateway-hmac',
          ai: env.GEMINI_API_KEY ? 'gemini' : env.OPENAI_API_KEY ? 'openai' : 'catalog-grounded-fallback',
          queue: env.REDIS_URL ? 'redis-bullmq' : 'in-process-scheduler',
          maps: env.GOOGLE_MAPS_API_KEY ? 'google-maps' : 'haversine-eta',
          storage: env.CLOUDINARY_CLOUD_NAME ? 'cloudinary' : 'dynamic-svg-assets',
        },
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.use(`${env.API_PREFIX}/auth`, authRoutes);
  app.use(`${env.API_PREFIX}`, catalogRoutes);
  app.use(`${env.API_PREFIX}/cart`, cartRoutes);
  app.use(`${env.API_PREFIX}/orders`, orderRoutes);
  app.use(`${env.API_PREFIX}/store`, storeRoutes);
  app.use(`${env.API_PREFIX}/delivery`, deliveryRoutes);
  app.use(`${env.API_PREFIX}/admin/delivery-partner`, adminRecruitmentRouter);
  app.use(`${env.API_PREFIX}/delivery-partner`, publicRecruitmentRouter);
  app.use(`/api/admin/delivery-partner`, adminRecruitmentRouter);
  app.use(`/api/delivery-partner`, publicRecruitmentRouter);
  app.use(`${env.API_PREFIX}/admin`, adminRoutes);
  app.use(`${env.API_PREFIX}`, featuresRoutes);
  app.use(`${env.API_PREFIX}`, ecosystemRoutes);
  app.use(`${env.API_PREFIX}`, intelligenceRoutes);
  app.use(`${env.API_PREFIX}`, enterpriseRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
