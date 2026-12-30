import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  registerSchema,
  loginSchema,
  requestOtpSchema,
  verifyOtpSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  addressSchema,
} from '@grocdash/validation';
import { User, Address, Wallet } from '../models/index.js';
import { SUBSTITUTION_PREFERENCES } from '@grocdash/shared-types';
import { env } from '../config/env.js';
import {
  authenticate,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  type AuthPayload,
} from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError, asyncHandler, generateOtp } from '../utils/helpers.js';
import { writeAuditLog } from '../services/notification.service.js';

const router = Router();

function buildAuthPayload(user: any): AuthPayload {
  return {
    userId: String(user._id),
    role: user.role,
    email: user.email,
    name: user.name,
    storeId: user.storeId ? String(user.storeId) : undefined,
  };
}

function setAuthCookies(res: any, accessToken: string, refreshToken: string) {
  const base = {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax' as const,
    path: '/',
  };
  res.cookie('gd_access_token', accessToken, { ...base, maxAge: 15 * 60 * 1000 });
  res.cookie('gd_refresh_token', refreshToken, { ...base, maxAge: 7 * 24 * 60 * 60 * 1000 });
}

function serializeUser(user: any, walletBalancePaise = 0) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    avatarUrl: user.avatarUrl,
    isEmailVerified: user.isEmailVerified,
    isPhoneVerified: user.isPhoneVerified,
    storeId: user.storeId ? String(user.storeId) : undefined,
    dietaryPreferences: user.dietaryPreferences || [],
    substitutionPreference: user.substitutionPreference || 'SIMILAR_BRAND',
    riderProfile: user.riderProfile,
    walletBalancePaise,
  };
}

router.post(
  '/register',
  validate(registerSchema),
  asyncHandler(async (req, res) => {
    const { name, email, phone, password } = req.body;
    const existing = await User.findOne({ email }).lean();
    if (existing) throw new AppError('An account with this email already exists', 409);

    if (phone) {
      const phoneExists = await User.findOne({ phone }).lean();
      if (phoneExists) throw new AppError('An account with this phone number already exists', 409);
    }

    const passwordHash = await bcrypt.hash(password, 12);
    // Strict privilege-escalation guard: public self-registration creates CUSTOMER accounts ONLY.
    // Store Managers and Delivery Partners must be provisioned through Admin approval workflows.
    const safeRole = 'CUSTOMER';

    const user = await User.create({
      name,
      email,
      phone: phone || undefined,
      passwordHash,
      role: safeRole,
      isEmailVerified: env.DEMO_MODE,
    });

    await Wallet.create({ userId: user._id, balancePaise: env.DEMO_MODE ? 50000 : 0 });

    const payload = buildAuthPayload(user);
    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);
    await User.findByIdAndUpdate(user._id, { $push: { refreshTokens: refreshToken } });
    setAuthCookies(res, accessToken, refreshToken);

    await writeAuditLog({
      actorId: String(user._id),
      actorEmail: user.email,
      actorRole: user.role,
      action: 'AUTH_REGISTER',
      entity: 'User',
      entityId: String(user._id),
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Account created successfully',
      data: {
        user: serializeUser(user, env.DEMO_MODE && safeRole === 'CUSTOMER' ? 50000 : 0),
        accessToken,
        refreshToken,
      },
    });
  })
);

router.post(
  '/login',
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const user = await User.findOne({ email, deletedAt: null }).select('+passwordHash +refreshTokens +failedLoginAttempts +lockUntil');
    if (!user || !user.isActive) {
      throw new AppError('Invalid email or password', 401);
    }
    if (user.lockUntil && user.lockUntil > new Date()) {
      const waitMin = Math.max(1, Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000));
      throw new AppError(`Account temporarily locked due to repeated failed attempts. Try again in ${waitMin} minute(s).`, 423);
    }
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      const shouldLock = nextAttempts >= 5;
      await User.findByIdAndUpdate(user._id, {
        $set: {
          failedLoginAttempts: shouldLock ? 0 : nextAttempts,
          ...(shouldLock ? { lockUntil: new Date(Date.now() + 15 * 60 * 1000) } : {}),
        },
      });
      await writeAuditLog({
        actorId: String(user._id),
        actorEmail: user.email,
        actorRole: user.role,
        action: shouldLock ? 'AUTH_ACCOUNT_LOCKED' : 'AUTH_LOGIN_FAILED',
        entity: 'User',
        entityId: String(user._id),
        metadata: { attempts: nextAttempts },
        ipAddress: req.ip,
      });
      throw new AppError(
        shouldLock
          ? 'Too many failed attempts. Account locked for 15 minutes.'
          : 'Invalid email or password',
        shouldLock ? 423 : 401
      );
    }

    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;
    const payload = buildAuthPayload(user);
    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);
    user.refreshTokens = [...(user.refreshTokens || []).slice(-4), refreshToken];
    await user.save();

    const wallet = await Wallet.findOne({ userId: user._id }).lean();
    setAuthCookies(res, accessToken, refreshToken);

    await writeAuditLog({
      actorId: String(user._id),
      actorEmail: user.email,
      actorRole: user.role,
      action: 'AUTH_LOGIN',
      entity: 'User',
      entityId: String(user._id),
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      data: {
        user: serializeUser(user, wallet?.balancePaise ?? 0),
        accessToken,
        refreshToken,
      },
    });
  })
);

router.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const incomingToken = req.body?.refreshToken || req.cookies?.gd_refresh_token;
    if (!incomingToken) throw new AppError('Refresh token missing', 401);

    let decoded: AuthPayload;
    try {
      decoded = verifyRefreshToken(incomingToken);
    } catch {
      throw new AppError('Refresh token expired or invalid', 401);
    }

    const user = await User.findById(decoded.userId).select('+refreshTokens');
    if (!user || !user.isActive || user.deletedAt) {
      throw new AppError('Refresh token revoked', 401);
    }
    // Refresh-token REUSE detection: if a cryptographically valid refresh token is no longer
    // in the user's active token list, assume theft/replay and revoke ALL sessions immediately.
    if (!user.refreshTokens.includes(incomingToken)) {
      user.refreshTokens = [];
      await user.save();
      res.clearCookie('gd_access_token');
      res.clearCookie('gd_refresh_token');
      await writeAuditLog({
        actorId: String(user._id),
        actorEmail: user.email,
        actorRole: user.role,
        action: 'AUTH_TOKEN_REUSE_DETECTED',
        entity: 'User',
        entityId: String(user._id),
        ipAddress: req.ip,
      });
      throw new AppError('Session invalidated due to token reuse. Please sign in again.', 401);
    }

    const payload = buildAuthPayload(user);
    const newAccessToken = signAccessToken(payload);
    const newRefreshToken = signRefreshToken(payload);
    user.refreshTokens = user.refreshTokens.filter((t) => t !== incomingToken).concat(newRefreshToken);
    await user.save();

    setAuthCookies(res, newAccessToken, newRefreshToken);
    res.json({
      success: true,
      data: { accessToken: newAccessToken, refreshToken: newRefreshToken },
    });
  })
);

router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const incomingToken = req.body?.refreshToken || req.cookies?.gd_refresh_token;
    if (incomingToken) {
      await User.updateOne({ refreshTokens: incomingToken }, { $pull: { refreshTokens: incomingToken } });
    }
    res.clearCookie('gd_access_token');
    res.clearCookie('gd_refresh_token');
    res.json({ success: true, data: { loggedOut: true } });
  })
);

router.get(
  '/sessions',
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user!.userId).select('+refreshTokens mfaEnabled').lean();
    if (!user) throw new AppError('User not found', 404);
    res.json({
      success: true,
      data: {
        activeSessionCount: user.refreshTokens?.length || 0,
        mfaEnabled: Boolean(user.mfaEnabled),
      },
    });
  })
);

router.post(
  '/logout-all',
  authenticate,
  asyncHandler(async (req, res) => {
    await User.findByIdAndUpdate(req.user!.userId, { $set: { refreshTokens: [] } });
    res.clearCookie('gd_access_token');
    res.clearCookie('gd_refresh_token');
    await writeAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'AUTH_LOGOUT_ALL',
      entity: 'User',
      entityId: req.user!.userId,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: { loggedOutAll: true } });
  })
);

router.post(
  '/otp/request',
  validate(requestOtpSchema),
  asyncHandler(async (req, res) => {
    const { phone } = req.body;
    const otp = generateOtp(6);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
    await User.findOneAndUpdate(
      { phone, deletedAt: null, isActive: true },
      { phoneOtp: otp, phoneOtpExpiresAt: expiresAt, phoneOtpAttempts: 0 }
    );

    if (env.DEMO_MODE) {
      console.log(`[OTP-DEV] Phone ${phone} => OTP ${otp}`);
    }
    res.json({
      success: true,
      message: env.DEMO_MODE
        ? 'OTP generated (development mode — shown in preview below)'
        : 'OTP sent to your mobile number',
      data: {
        sent: true,
        ...(env.DEMO_MODE ? { devOtpPreview: otp, mode: 'DEMO_ADAPTER' } : {}),
      },
    });
  })
);

router.post(
  '/otp/verify',
  validate(verifyOtpSchema),
  asyncHandler(async (req, res) => {
    const { phone, otp } = req.body;
    const user = await User.findOne({ phone, deletedAt: null }).select('+phoneOtp +phoneOtpExpiresAt +phoneOtpAttempts +refreshTokens');
    const otpMatches = (() => {
      if (!user?.phoneOtp || typeof otp !== 'string') return false;
      const a = Buffer.from(user.phoneOtp);
      const b = Buffer.from(otp);
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    })();
    if (!user || !user.isActive || !user.phoneOtp || !user.phoneOtpExpiresAt || user.phoneOtpExpiresAt < new Date()) {
      throw new AppError('Invalid or expired OTP', 400);
    }
    if (!otpMatches) {
      const nextTries = (user.phoneOtpAttempts || 0) + 1;
      if (nextTries >= 5) {
        user.phoneOtp = undefined;
        user.phoneOtpExpiresAt = undefined;
        user.phoneOtpAttempts = 0;
        await user.save();
        throw new AppError('Too many invalid OTP attempts. Please request a new OTP.', 429);
      }
      user.phoneOtpAttempts = nextTries;
      await user.save();
      throw new AppError('Invalid or expired OTP', 400);
    }
    user.phoneOtpAttempts = 0;
    user.isPhoneVerified = true;
    user.phoneOtp = undefined;
    user.phoneOtpExpiresAt = undefined;
    const payload = buildAuthPayload(user);
    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);
    user.refreshTokens = [...(user.refreshTokens || []).slice(-4), refreshToken];
    await user.save();
    setAuthCookies(res, accessToken, refreshToken);
    res.json({
      success: true,
      data: { user: serializeUser(user), accessToken, refreshToken },
    });
  })
);

router.post(
  '/forgot-password',
  validate(forgotPasswordSchema),
  asyncHandler(async (req, res) => {
    const { email } = req.body;
    const user = await User.findOne({ email, deletedAt: null, isActive: true });
    let resetTokenPreview: string | undefined;
    if (user) {
      const token = crypto.randomBytes(24).toString('hex');
      user.passwordResetToken = crypto.createHash('sha256').update(token).digest('hex');
      user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
      await user.save();
      if (env.DEMO_MODE) resetTokenPreview = token;
    }
    res.json({
      success: true,
      message: 'If an account matches that email, a password reset link has been generated.',
      data: { requested: true, ...(resetTokenPreview ? { devResetToken: resetTokenPreview } : {}) },
    });
  })
);

router.post(
  '/reset-password',
  validate(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    const { token, password } = req.body;
    const hashed = crypto.createHash('sha256').update(token).digest('hex');
    const user = await User.findOne({
      passwordResetToken: hashed,
      passwordResetExpiresAt: { $gt: new Date() },
      deletedAt: null,
      isActive: true,
    }).select('+passwordHash +passwordResetToken +passwordResetExpiresAt +refreshTokens');
    if (!user) throw new AppError('Reset token is invalid or expired', 400);
    user.passwordHash = await bcrypt.hash(password, 12);
    user.passwordResetToken = undefined;
    user.passwordResetExpiresAt = undefined;
    user.refreshTokens = [];
    await user.save();
    res.json({ success: true, message: 'Password updated. Please log in again.', data: { reset: true } });
  })
);

router.get('/google/status', (_req, res) => {
  res.json({
    success: true,
    data: {
      configured: Boolean(process.env.GOOGLE_CLIENT_ID),
      message: process.env.GOOGLE_CLIENT_ID
        ? 'Google OAuth ready'
        : 'Google OAuth adapter ready — set GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET to enable live sign-in.',
    },
  });
});

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user!.userId).lean();
    if (!user) throw new AppError('User not found', 404);
    const wallet = await Wallet.findOne({ userId: user._id }).lean();
    res.json({ success: true, data: serializeUser(user, wallet?.balancePaise ?? 0) });
  })
);

router.patch(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const allowed: Record<string, unknown> = {};
    if (typeof req.body.name === 'string' && req.body.name.trim().length >= 2) {
      allowed.name = req.body.name.trim().slice(0, 80);
    }
    if (Array.isArray(req.body.dietaryPreferences)) {
      allowed.dietaryPreferences = req.body.dietaryPreferences.slice(0, 10).map(String);
    }
    if (
      typeof req.body.substitutionPreference === 'string' &&
      (SUBSTITUTION_PREFERENCES as readonly string[]).includes(req.body.substitutionPreference)
    ) {
      allowed.substitutionPreference = req.body.substitutionPreference;
    }
    const user = await User.findByIdAndUpdate(req.user!.userId, allowed, { new: true }).lean();
    res.json({ success: true, data: serializeUser(user) });
  })
);

// Addresses CRUD
router.get(
  '/addresses',
  authenticate,
  asyncHandler(async (req, res) => {
    const addresses = await Address.find({ userId: req.user!.userId, deletedAt: null }).sort({ isDefault: -1, createdAt: -1 }).lean();
    res.json({ success: true, data: addresses });
  })
);

router.post(
  '/addresses',
  authenticate,
  validate(addressSchema),
  asyncHandler(async (req, res) => {
    const body = req.body;
    if (body.isDefault) {
      await Address.updateMany({ userId: req.user!.userId }, { isDefault: false });
    }
    const existingCount = await Address.countDocuments({ userId: req.user!.userId, deletedAt: null });
    const addr = await Address.create({
      userId: req.user!.userId,
      label: body.label,
      recipientName: body.recipientName,
      phone: body.phone || undefined,
      line1: body.line1,
      line2: body.line2,
      landmark: body.landmark,
      city: body.city,
      state: body.state,
      pincode: body.pincode,
      location: { lat: body.lat, lng: body.lng },
      isDefault: body.isDefault || existingCount === 0,
    });
    res.status(201).json({ success: true, data: addr });
  })
);

router.patch(
  '/addresses/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const allowed: Record<string, unknown> = {};
    for (const k of ['label', 'recipientName', 'phone', 'line1', 'line2', 'landmark', 'city', 'state', 'pincode']) {
      if (req.body[k] !== undefined) allowed[k] = req.body[k];
    }
    if (req.body.lat !== undefined && req.body.lng !== undefined) {
      allowed.location = { lat: Number(req.body.lat), lng: Number(req.body.lng) };
    }
    const addr = await Address.findOneAndUpdate(
      { _id: req.params.id, userId: req.user!.userId, deletedAt: null },
      allowed,
      { new: true }
    );
    if (!addr) throw new AppError('Address not found', 404);
    res.json({ success: true, data: addr });
  })
);

router.post(
  '/change-password',
  authenticate,
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword || String(newPassword).length < 8 || !/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      throw new AppError('New password must be at least 8 characters with a letter and number.', 400);
    }
    const user = await User.findById(req.user!.userId).select('+passwordHash');
    if (!user) throw new AppError('User not found', 404);
    if (user.passwordHash) {
      const ok = await bcrypt.compare(String(currentPassword || ''), user.passwordHash);
      if (!ok) throw new AppError('Current password is incorrect', 400);
    }
    user.passwordHash = await bcrypt.hash(String(newPassword), 12);
    // Invalidate all existing refresh tokens after a password change
    user.refreshTokens = [];
    await user.save();
    res.json({ success: true, message: 'Password updated successfully.', data: { updated: true } });
  })
);

router.delete(
  '/addresses/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const addr = await Address.findOneAndUpdate(
      { _id: req.params.id, userId: req.user!.userId },
      { deletedAt: new Date() },
      { new: true }
    );
    if (!addr) throw new AppError('Address not found', 404);
    res.json({ success: true, data: { deleted: true } });
  })
);

router.patch(
  '/addresses/:id/default',
  authenticate,
  asyncHandler(async (req, res) => {
    const addr = await Address.findOne({ _id: req.params.id, userId: req.user!.userId, deletedAt: null });
    if (!addr) throw new AppError('Address not found', 404);
    await Address.updateMany({ userId: req.user!.userId }, { isDefault: false });
    addr.isDefault = true;
    await addr.save();
    res.json({ success: true, data: addr });
  })
);

export default router;
