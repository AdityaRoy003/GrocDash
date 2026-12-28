import { Router } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import { z } from 'zod';
import {
  DeliveryPartnerApplication,
  StorePartnerEnquiry,
  Store,
  StoreEmployee,
  Product,
  Inventory,
  Category,
  User,
  DOCUMENT_TYPES,
  APPLICATION_STATUSES,
  type DocumentType,
} from '../models/index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError, asyncHandler, parsePagination } from '../utils/helpers.js';
import {
  encryptSensitive,
  maskTail,
  generateApplicantId,
  generateTrackingToken,
  hashTrackingToken,
} from '../services/crypto.service.js';
import { sendRecruitmentEmail } from '../services/email.service.js';
import { createNotification, writeAuditLog } from '../services/notification.service.js';

// Private, non-public directory for sensitive recruitment documents
const PRIVATE_UPLOAD_DIR = path.resolve(process.cwd(), 'private-uploads', 'recruitment');
fs.mkdirSync(PRIVATE_UPLOAD_DIR, { recursive: true });

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, PRIVATE_UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '') || '.bin';
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      return cb(new AppError('Invalid file type. Allowed: JPG, PNG, WebP, or PDF (max 5 MB).', 400));
    }
    cb(null, true);
  },
});

const applySchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  dateOfBirth: z.string().min(8).max(20),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().regex(/^(\+91)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  gender: z.string().max(30).optional(),
  address: z.string().trim().min(5).max(300),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pincode: z.string().regex(/^[1-9]\d{5}$/, 'Valid 6-digit pincode required'),
  vehicleDetails: z.object({
    vehicleType: z.enum(['EV', 'SCOOTER', 'BIKE', 'CYCLE']),
    registrationNumber: z.string().max(30).optional(),
    ownershipType: z.enum(['OWNED', 'RENTED', 'LEASED']).default('OWNED'),
    preferredArea: z.string().max(120).optional().default(''),
  }),
  drivingLicenceNumber: z.string().max(40).optional(),
  availability: z.object({
    preferredWorkingHours: z.string().max(80).default('Morning & Evening'),
    employmentType: z.enum(['FULL_TIME', 'PART_TIME', 'FLEXIBLE']).default('FLEXIBLE'),
    preferredServiceArea: z.string().max(120).optional().default(''),
    availableDays: z.array(z.string()).max(7).default(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']),
  }),
  bankDetails: z
    .object({
      accountHolderName: z.string().max(100).optional(),
      bankName: z.string().max(100).optional(),
      accountNumber: z.string().max(30).optional(),
      ifscCode: z.string().max(20).optional(),
    })
    .optional(),
  consent: z.object({
    termsAccepted: z.literal(true, { errorMap: () => ({ message: 'You must accept the terms & conditions' }) }),
    privacyAccepted: z.literal(true, { errorMap: () => ({ message: 'You must accept the privacy consent' }) }),
    accuracyDeclared: z.literal(true, { errorMap: () => ({ message: 'Please declare your information is accurate' }) }),
  }),
});

const storeEnquirySchema = z.object({
  storeName: z.string().trim().min(2).max(120),
  ownerName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().regex(/^(\+91)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  city: z.string().trim().min(2).max(80),
  pincode: z.string().regex(/^[1-9]\d{5}$/, 'Valid 6-digit pincode required'),
  storeType: z.enum(['KIRANA', 'SUPERMARKET', 'ORGANIC', 'DARK_STORE', 'OTHER']).default('KIRANA'),
  message: z.string().max(1000).optional(),
});

function sanitizeForPublic(doc: any) {
  return {
    _id: String(doc._id),
    applicantId: doc.applicantId,
    fullName: doc.fullName,
    email: doc.email,
    phoneMasked: maskTail(doc.phone, 4),
    city: doc.city,
    state: doc.state,
    pincode: doc.pincode,
    vehicleDetails: doc.vehicleDetails,
    drivingLicenceMasked: doc.drivingLicence?.last4 ? maskTail(doc.drivingLicence.last4, 4) : '—',
    availability: doc.availability,
    bankDetailsMasked: doc.bankDetails?.accountLast4
      ? {
          accountHolderName: doc.bankDetails.accountHolderName,
          bankName: doc.bankDetails.bankName,
          accountNumberMasked: `********${doc.bankDetails.accountLast4}`,
          ifscCode: doc.bankDetails.ifscCode,
        }
      : null,
    documents: (doc.documents || []).map((d: any) => ({
      docId: d.docId,
      type: d.type,
      originalName: d.originalName,
      mimeType: d.mimeType,
      sizeBytes: d.sizeBytes,
      verified: d.verified,
      uploadedAt: d.uploadedAt,
    })),
    applicationStatus: doc.applicationStatus,
    missingDocuments: doc.missingDocuments || [],
    verificationNotes: doc.verificationNotes,
    rejectionReason: doc.rejectionReason,
    onboardingInstructions: doc.onboardingInstructions,
    statusHistory: doc.statusHistory || [],
    submittedAt: doc.submittedAt,
    reviewedAt: doc.reviewedAt,
    createdAt: doc.createdAt,
  };
}

async function verifyApplicantAccess(applicantId: string, trackingToken?: string) {
  if (!applicantId || !trackingToken) {
    throw new AppError('Application ID and private tracking token are required.', 401);
  }
  const app = await DeliveryPartnerApplication.findOne({ applicantId: applicantId.trim().toUpperCase() }).select('+trackingTokenHash');
  if (!app) {
    throw new AppError('Application not found or invalid credentials.', 404);
  }
  const incomingHash = hashTrackingToken(trackingToken.trim());
  const ok = crypto.timingSafeEqual(Buffer.from(app.trackingTokenHash), Buffer.from(incomingHash));
  if (!ok) {
    throw new AppError('Invalid tracking token for this application.', 403);
  }
  return app;
}

// =====================================================================
// PUBLIC DELIVERY PARTNER RECRUITMENT ROUTES
// =====================================================================
export const publicRecruitmentRouter = Router();

// Honest real DB counts for landing page trust strip (never fabricated stats)
publicRecruitmentRouter.get(
  '/public-stats',
  asyncHandler(async (_req, res) => {
    const [activeStores, categories, verifiedRiders] = await Promise.all([
      Store.countDocuments({ isActive: true, verificationStatus: 'VERIFIED' }),
      Category.countDocuments({ isActive: true }),
      User.countDocuments({ role: 'DELIVERY_PARTNER', isActive: true, 'riderProfile.verificationStatus': 'VERIFIED' }),
    ]);
    res.json({ success: true, data: { activeStores, categories, verifiedRiders } });
  })
);

publicRecruitmentRouter.post(
  '/apply',
  validate(applySchema),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const duplicate = await DeliveryPartnerApplication.findOne({
      email: b.email,
      applicationStatus: { $in: ['SUBMITTED', 'PENDING_REVIEW', 'DOCUMENT_VERIFICATION', 'APPROVED', 'ONBOARDING', 'ACTIVE'] },
    }).lean();
    if (duplicate) {
      throw new AppError(
        `An active application (${duplicate.applicantId}) already exists for this email. Use the status tracker to check progress.`,
        409
      );
    }

    const applicantId = generateApplicantId();
    const trackingToken = generateTrackingToken();
    const trackingTokenHash = hashTrackingToken(trackingToken);

    const licenceClean = (b.drivingLicenceNumber || '').replace(/\s+/g, '');
    const bankAccClean = (b.bankDetails?.accountNumber || '').replace(/\s+/g, '');

    const doc = await DeliveryPartnerApplication.create({
      applicantId,
      trackingTokenHash,
      fullName: b.fullName,
      dateOfBirth: b.dateOfBirth,
      email: b.email,
      phone: b.phone,
      gender: b.gender,
      address: b.address,
      city: b.city,
      state: b.state,
      pincode: b.pincode,
      vehicleDetails: b.vehicleDetails,
      drivingLicence: licenceClean
        ? { numberEncrypted: encryptSensitive(licenceClean), last4: licenceClean.slice(-4) }
        : undefined,
      availability: b.availability,
      bankDetails: bankAccClean
        ? {
            accountHolderName: b.bankDetails?.accountHolderName,
            bankName: b.bankDetails?.bankName,
            accountNumberEncrypted: encryptSensitive(bankAccClean),
            accountLast4: bankAccClean.slice(-4),
            ifscCode: b.bankDetails?.ifscCode?.toUpperCase(),
          }
        : undefined,
      consent: {
        termsAccepted: true,
        privacyAccepted: true,
        accuracyDeclared: true,
        acceptedAt: new Date(),
      },
      applicationStatus: 'PENDING_REVIEW',
      submittedAt: new Date(),
      statusHistory: [
        {
          status: 'PENDING_REVIEW',
          note: 'Application submitted online via GrocDash Recruitment Portal',
          timestamp: new Date(),
        },
      ],
    });

    await sendRecruitmentEmail({
      to: doc.email,
      template: 'APPLICATION_RECEIVED',
      context: { name: doc.fullName, applicantId },
    });

    await writeAuditLog({
      actorEmail: doc.email,
      action: 'RIDER_APPLICATION_SUBMITTED',
      entity: 'DeliveryPartnerApplication',
      entityId: String(doc._id),
      metadata: { applicantId, city: doc.city, vehicleType: doc.vehicleDetails.vehicleType },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Application submitted successfully! Save your Application ID and private tracking token securely.',
      data: {
        applicantId,
        trackingToken, // Shown once on creation; stored hashed on backend
        application: sanitizeForPublic(doc),
      },
    });
  })
);

publicRecruitmentRouter.get(
  '/application-status',
  asyncHandler(async (req, res) => {
    const applicantId = String(req.query.applicantId || '');
    const trackingToken = String(req.query.token || req.headers['x-tracking-token'] || '');
    const app = await verifyApplicantAccess(applicantId, trackingToken);
    res.json({ success: true, data: sanitizeForPublic(app) });
  })
);

publicRecruitmentRouter.put(
  '/update-application',
  asyncHandler(async (req, res) => {
    const applicantId = String(req.body.applicantId || '');
    const trackingToken = String(req.body.trackingToken || req.headers['x-tracking-token'] || '');
    const app = await verifyApplicantAccess(applicantId, trackingToken);

    if (!['DRAFT', 'PENDING_REVIEW', 'ADDITIONAL_INFORMATION_REQUIRED'].includes(app.applicationStatus)) {
      throw new AppError(`Application cannot be edited while status is ${app.applicationStatus}`, 409);
    }

    if (typeof req.body.address === 'string' && req.body.address.trim().length >= 5) {
      app.address = req.body.address.trim();
    }
    if (req.body.availability?.preferredWorkingHours) {
      app.availability.preferredWorkingHours = String(req.body.availability.preferredWorkingHours);
    }
    if (req.body.vehicleDetails?.registrationNumber) {
      app.vehicleDetails.registrationNumber = String(req.body.vehicleDetails.registrationNumber).toUpperCase();
    }
    if (req.body.drivingLicenceNumber) {
      const clean = String(req.body.drivingLicenceNumber).replace(/\s+/g, '');
      app.drivingLicence = { numberEncrypted: encryptSensitive(clean), last4: clean.slice(-4) };
    }
    if (req.body.resubmit && app.applicationStatus === 'ADDITIONAL_INFORMATION_REQUIRED') {
      app.applicationStatus = 'DOCUMENT_VERIFICATION';
      app.statusHistory.push({
        status: 'DOCUMENT_VERIFICATION',
        note: 'Applicant submitted requested updates/documents',
        timestamp: new Date(),
      });
    }
    await app.save();

    res.json({ success: true, data: sanitizeForPublic(app) });
  })
);

publicRecruitmentRouter.post(
  '/upload-document',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new AppError('No document file provided', 400);

    const applicantId = String(req.body.applicantId || '');
    const trackingToken = String(req.body.trackingToken || req.headers['x-tracking-token'] || '');
    const docType = String(req.body.docType || '').toUpperCase() as DocumentType;

    if (!DOCUMENT_TYPES.includes(docType)) {
      fs.unlink(req.file.path, () => {});
      throw new AppError(`Invalid document type. Allowed: ${DOCUMENT_TYPES.join(', ')}`, 400);
    }

    let app;
    try {
      app = await verifyApplicantAccess(applicantId, trackingToken);
    } catch (err) {
      fs.unlink(req.file.path, () => {});
      throw err;
    }

    const docId = crypto.randomUUID();
    // Replace existing doc of same type if re-uploading
    const oldIdx = app.documents.findIndex((d) => d.type === docType);
    if (oldIdx >= 0) {
      const oldPath = path.join(PRIVATE_UPLOAD_DIR, app.documents[oldIdx].storedFilename);
      fs.unlink(oldPath, () => {});
      app.documents.splice(oldIdx, 1);
    }

    app.documents.push({
      docId,
      type: docType,
      originalName: req.file.originalname.slice(0, 120),
      storedFilename: req.file.filename,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      verified: false,
      uploadedAt: new Date(),
    });

    app.missingDocuments = app.missingDocuments.filter((t) => t !== docType);
    if (app.applicationStatus === 'ADDITIONAL_INFORMATION_REQUIRED' && app.missingDocuments.length === 0) {
      app.applicationStatus = 'DOCUMENT_VERIFICATION';
      app.statusHistory.push({
        status: 'DOCUMENT_VERIFICATION',
        note: 'All requested documents uploaded by applicant',
        timestamp: new Date(),
      });
    }
    await app.save();

    res.status(201).json({
      success: true,
      data: { docId, type: docType, applicationStatus: app.applicationStatus, missingDocuments: app.missingDocuments },
    });
  })
);

publicRecruitmentRouter.post(
  '/set-password',
  asyncHandler(async (req, res) => {
    const applicantId = String(req.body.applicantId || '');
    const trackingToken = String(req.body.trackingToken || req.headers['x-tracking-token'] || '');
    const password = String(req.body.password || '');

    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      throw new AppError('Password must be at least 8 characters and include both a letter and a number.', 400);
    }

    const app = await verifyApplicantAccess(applicantId, trackingToken);
    if (!['APPROVED', 'ONBOARDING', 'ACTIVE'].includes(app.applicationStatus)) {
      throw new AppError('Password setup is only available after your application is approved.', 403);
    }

    const user = app.linkedUserId
      ? await User.findById(app.linkedUserId)
      : await User.findOne({ $or: [{ email: app.email }, { phone: app.phone }] });
    if (!user) {
      throw new AppError('Linked delivery partner account not found. Please contact admin support.', 404);
    }

    user.passwordHash = await bcrypt.hash(password, 10);
    user.isActive = true;
    await user.save();

    if (app.applicationStatus === 'APPROVED') {
      app.applicationStatus = 'ONBOARDING';
      app.statusHistory.push({
        status: 'ONBOARDING',
        note: 'Applicant set Delivery Partner App password',
        timestamp: new Date(),
      });
      await app.save();
    }

    await writeAuditLog({
      actorId: String(user._id),
      actorEmail: user.email,
      actorRole: user.role,
      action: 'RIDER_PASSWORD_SET',
      entity: 'DeliveryPartnerApplication',
      entityId: String(app._id),
      metadata: { applicantId: app.applicantId },
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: 'Password set successfully! You can now sign in to the Delivery Partner App.',
      data: { email: user.email, loginUrl: 'http://localhost:5175' },
    });
  })
);

publicRecruitmentRouter.post(
  '/store-enquiry',
  validate(storeEnquirySchema),
  asyncHandler(async (req, res) => {
    const enquiry = await StorePartnerEnquiry.create(req.body);
    res.status(201).json({
      success: true,
      message: 'Thank you! Our local store partnerships team will contact you shortly.',
      data: { id: String(enquiry._id), storeName: enquiry.storeName, status: enquiry.status },
    });
  })
);

// =====================================================================
// ADMIN RECRUITMENT MANAGEMENT ROUTES (STRICTLY RBAC-PROTECTED)
// =====================================================================
export const adminRecruitmentRouter = Router();

adminRecruitmentRouter.use(authenticate, authorize('SUPER_ADMIN', 'ADMIN', 'SUPPORT_AGENT'));

adminRecruitmentRouter.get(
  '/applications',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query as Record<string, any>, 30, 100);
    const filter: any = {};
    if (req.query.status && req.query.status !== 'ALL') filter.applicationStatus = String(req.query.status);
    if (req.query.city) {
      const safeCity = String(req.query.city).trim().slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.city = new RegExp(safeCity, 'i');
    }

    const [docs, total, allCounts, activeDeliveryPartners] = await Promise.all([
      DeliveryPartnerApplication.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      DeliveryPartnerApplication.countDocuments(filter),
      DeliveryPartnerApplication.aggregate([{ $group: { _id: '$applicationStatus', count: { $sum: 1 } } }]),
      User.countDocuments({ role: 'DELIVERY_PARTNER', isActive: true, 'riderProfile.verificationStatus': 'VERIFIED' }),
    ]);

    const byStatus: Record<string, number> = {};
    let totalAll = 0;
    for (const c of allCounts) {
      byStatus[c._id] = c.count;
      totalAll += c.count;
    }

    res.json({
      success: true,
      data: {
        applications: docs.map(sanitizeForPublic),
        kpis: {
          totalApplications: totalAll,
          pendingApplications: (byStatus.PENDING_REVIEW || 0) + (byStatus.SUBMITTED || 0),
          underVerification: byStatus.DOCUMENT_VERIFICATION || 0,
          approvedApplicants: (byStatus.APPROVED || 0) + (byStatus.ONBOARDING || 0) + (byStatus.ACTIVE || 0),
          rejectedApplications: byStatus.REJECTED || 0,
          needsCorrection: byStatus.ADDITIONAL_INFORMATION_REQUIRED || 0,
          activeDeliveryPartners,
        },
      },
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  })
);

adminRecruitmentRouter.get(
  '/applications/:id',
  asyncHandler(async (req, res) => {
    const app = await DeliveryPartnerApplication.findById(req.params.id).lean();
    if (!app) throw new AppError('Application not found', 404);
    res.json({ success: true, data: sanitizeForPublic(app) });
  })
);

// Authenticated, authorized private document download (never exposed publicly!)
adminRecruitmentRouter.get(
  '/applications/:id/documents/:docId',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const app = await DeliveryPartnerApplication.findById(req.params.id).lean();
    if (!app) throw new AppError('Application not found', 404);
    const doc = app.documents.find((d) => d.docId === req.params.docId);
    if (!doc) throw new AppError('Document not found', 404);
    const filePath = path.resolve(PRIVATE_UPLOAD_DIR, doc.storedFilename);
    if (!filePath.startsWith(PRIVATE_UPLOAD_DIR) || !fs.existsSync(filePath)) {
      throw new AppError('Document file missing on storage', 404);
    }
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${doc.originalName.replace(/"/g, '')}"`);
    res.setHeader('Cache-Control', 'no-store');
    fs.createReadStream(filePath).pipe(res);
  })
);

adminRecruitmentRouter.patch(
  '/applications/:id/status',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const status = String(req.body.status || '').toUpperCase() as any;
    if (!APPLICATION_STATUSES.includes(status)) {
      throw new AppError('Invalid application status', 400);
    }
    const notes = typeof req.body.notes === 'string' ? req.body.notes.trim().slice(0, 600) : '';
    const rejectionReason = typeof req.body.rejectionReason === 'string' ? req.body.rejectionReason.trim().slice(0, 400) : '';

    const app = await DeliveryPartnerApplication.findById(req.params.id);
    if (!app) throw new AppError('Application not found', 404);

    app.applicationStatus = status;
    if (notes) app.verificationNotes = notes;
    if (status === 'REJECTED' && rejectionReason) app.rejectionReason = rejectionReason;
    app.reviewedAt = new Date();
    app.reviewedBy = req.user!.userId as any;
    app.statusHistory.push({
      status,
      note: rejectionReason || notes || `Status updated to ${status}`,
      timestamp: new Date(),
      actorId: req.user!.userId as any,
    });

    let provisionedUser: any = null;
    let tempPasswordIssued: string | undefined;

    // On APPROVED: Safely provision or link a DELIVERY_PARTNER User (prevent duplicates!)
    if (status === 'APPROVED' || status === 'ONBOARDING' || status === 'ACTIVE') {
      let existingUser = await User.findOne({ $or: [{ email: app.email }, { phone: app.phone }] });
      if (!existingUser) {
        tempPasswordIssued = `GD@${crypto.randomBytes(4).toString('hex')}`;
        const passwordHash = await bcrypt.hash(tempPasswordIssued, 10);
        existingUser = await User.create({
          name: app.fullName,
          email: app.email,
          phone: app.phone,
          passwordHash,
          role: 'DELIVERY_PARTNER',
          isEmailVerified: true,
          isPhoneVerified: true,
          isActive: true,
          riderProfile: {
            vehicleType: app.vehicleDetails.vehicleType,
            vehicleNumber: app.vehicleDetails.registrationNumber,
            verificationStatus: 'VERIFIED',
            isOnline: false,
            rating: 5.0,
            totalDeliveries: 0,
            earningsPaise: 0,
          },
        });
      } else {
        existingUser.role = existingUser.role === 'CUSTOMER' ? 'DELIVERY_PARTNER' : existingUser.role;
        // Avoid spreading the Mongoose subdocument (which injects `currentLocation: undefined` and triggers a CastError).
        existingUser.set('riderProfile.vehicleType', app.vehicleDetails.vehicleType);
        if (app.vehicleDetails.registrationNumber) {
          existingUser.set('riderProfile.vehicleNumber', app.vehicleDetails.registrationNumber);
        }
        existingUser.set('riderProfile.verificationStatus', 'VERIFIED');
        if (existingUser.riderProfile?.isOnline === undefined) {
          existingUser.set('riderProfile.isOnline', false);
        }
        if (existingUser.riderProfile?.rating === undefined) {
          existingUser.set('riderProfile.rating', 5.0);
        }
        if (existingUser.riderProfile?.totalDeliveries === undefined) {
          existingUser.set('riderProfile.totalDeliveries', 0);
        }
        if (existingUser.riderProfile?.earningsPaise === undefined) {
          existingUser.set('riderProfile.earningsPaise', 0);
        }
        await existingUser.save();
      }
      app.linkedUserId = existingUser._id as any;
      app.onboardingInstructions =
        'Your partner profile is approved. Sign in to the GrocDash Delivery Partner App (port 5175 in dev), complete safety onboarding, and toggle ONLINE when ready to accept orders.';
      provisionedUser = { id: String(existingUser._id), email: existingUser.email, role: existingUser.role };

      await createNotification({
        userId: String(existingUser._id),
        title: 'GrocDash Rider Account Approved!',
        message: `Application ${app.applicantId} approved. Complete onboarding to start receiving deliveries.`,
        type: 'SYSTEM',
      });
    }

    await app.save();

    const emailTemplate =
      status === 'APPROVED'
        ? 'APPROVED'
        : status === 'REJECTED'
          ? 'REJECTED'
          : status === 'DOCUMENT_VERIFICATION'
            ? 'UNDER_REVIEW'
            : status === 'ONBOARDING'
              ? 'ONBOARDING_INSTRUCTIONS'
              : null;
    if (emailTemplate) {
      await sendRecruitmentEmail({
        to: app.email,
        template: emailTemplate,
        context: { name: app.fullName, applicantId: app.applicantId, notes: rejectionReason || notes },
      });
    }

    await writeAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: `RIDER_APPLICATION_${status}`,
      entity: 'DeliveryPartnerApplication',
      entityId: String(app._id),
      metadata: { applicantId: app.applicantId, status, provisionedUserId: provisionedUser?.id },
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      data: {
        application: sanitizeForPublic(app),
        provisionedUser,
        ...(tempPasswordIssued ? { tempOnboardingPassword: tempPasswordIssued } : {}),
      },
    });
  })
);

adminRecruitmentRouter.post(
  '/applications/:id/request-correction',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const app = await DeliveryPartnerApplication.findById(req.params.id);
    if (!app) throw new AppError('Application not found', 404);
    const missingDocuments: DocumentType[] = Array.isArray(req.body.missingDocuments)
      ? req.body.missingDocuments.filter((d: string) => DOCUMENT_TYPES.includes(d as DocumentType))
      : [];
    const notes = String(req.body.notes || 'Please re-upload clearer copies of the requested documents.').slice(0, 600);

    app.applicationStatus = 'ADDITIONAL_INFORMATION_REQUIRED';
    app.missingDocuments = missingDocuments;
    app.verificationNotes = notes;
    app.statusHistory.push({
      status: 'ADDITIONAL_INFORMATION_REQUIRED',
      note: `${notes}${missingDocuments.length ? ` (Missing: ${missingDocuments.join(', ')})` : ''}`,
      timestamp: new Date(),
      actorId: req.user!.userId as any,
    });
    await app.save();

    await sendRecruitmentEmail({
      to: app.email,
      template: 'DOCUMENTS_REQUESTED',
      context: { name: app.fullName, applicantId: app.applicantId, notes },
    });

    await writeAuditLog({
      actorId: req.user!.userId,
      actorRole: req.user!.role,
      action: 'RIDER_APPLICATION_CORRECTION_REQUESTED',
      entity: 'DeliveryPartnerApplication',
      entityId: String(app._id),
      metadata: { applicantId: app.applicantId, missingDocuments },
    });

    res.json({ success: true, data: sanitizeForPublic(app) });
  })
);

adminRecruitmentRouter.post(
  '/applications/:id/set-password',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const password = String(req.body.password || '');
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      throw new AppError('Password must be at least 8 characters and include both a letter and a number.', 400);
    }

    const app = await DeliveryPartnerApplication.findById(req.params.id);
    if (!app) throw new AppError('Application not found', 404);
    if (!['APPROVED', 'ONBOARDING', 'ACTIVE'].includes(app.applicationStatus)) {
      throw new AppError('Approve the application before setting a rider password.', 409);
    }

    const user = app.linkedUserId
      ? await User.findById(app.linkedUserId)
      : await User.findOne({ $or: [{ email: app.email }, { phone: app.phone }] });
    if (!user) throw new AppError('Linked delivery partner user account not found.', 404);

    user.passwordHash = await bcrypt.hash(password, 10);
    user.isActive = true;
    await user.save();

    await writeAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'ADMIN_RIDER_PASSWORD_RESET',
      entity: 'DeliveryPartnerApplication',
      entityId: String(app._id),
      metadata: { applicantId: app.applicantId, targetEmail: user.email },
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: `Password updated for ${user.email}. They can now log in at http://localhost:5175.`,
      data: { email: user.email, loginUrl: 'http://localhost:5175' },
    });
  })
);

adminRecruitmentRouter.get(
  '/store-enquiries',
  asyncHandler(async (_req, res) => {
    const enquiries = await StorePartnerEnquiry.find()
      .populate('linkedStoreId', 'name code verificationStatus isActive')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ success: true, data: enquiries });
  })
);

adminRecruitmentRouter.patch(
  '/store-enquiries/:id/status',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const allowedStatuses = ['NEW', 'CONTACTED', 'VERIFIED', 'APPROVED', 'ONBOARDING', 'REJECTED', 'CLOSED'];
    const status = String(req.body.status || '').toUpperCase();
    if (!allowedStatuses.includes(status)) {
      throw new AppError('Invalid store enquiry status', 400);
    }

    const enquiry = await StorePartnerEnquiry.findById(req.params.id);
    if (!enquiry) throw new AppError('Store enquiry not found', 404);

    enquiry.status = status as any;
    if (typeof req.body.notes === 'string') enquiry.verificationNotes = req.body.notes.trim().slice(0, 600);
    if (status === 'REJECTED' && typeof req.body.rejectionReason === 'string') {
      enquiry.rejectionReason = req.body.rejectionReason.trim().slice(0, 400);
    }
    enquiry.reviewedAt = new Date();
    enquiry.reviewedBy = req.user!.userId as any;

    let provisionedStore: any = null;
    let provisionedUser: any = null;
    let tempPasswordIssued: string | undefined;

    if (status === 'APPROVED' || status === 'ONBOARDING') {
      // 1. Provision or link Store record
      let storeDoc = enquiry.linkedStoreId
        ? await Store.findById(enquiry.linkedStoreId)
        : await Store.findOne({ email: enquiry.email });

      if (!storeDoc) {
        const randCode = crypto.randomBytes(2).toString('hex').toUpperCase();
        const cityCode = enquiry.city.slice(0, 3).toUpperCase().replace(/[^A-Z]/g, 'X');
        const slugBase = enquiry.storeName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'partner-store';
        const { DeliveryZone } = await import('../models/index.js');
        const matchingZone = await DeliveryZone.findOne({
          $or: [
            { pincodes: enquiry.pincode },
            { city: new RegExp(`^${enquiry.city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
          ],
        }).lean();
        storeDoc = await Store.create({
          name: enquiry.storeName,
          slug: `${slugBase}-${randCode.toLowerCase()}`,
          code: `${cityCode}-${randCode}`,
          phone: enquiry.phone,
          email: enquiry.email,
          address: {
            line1: `${enquiry.storeName}, ${enquiry.city}`,
            city: enquiry.city,
            state: matchingZone?.state || (enquiry as any).state || 'India',
            pincode: enquiry.pincode,
          },
          location: matchingZone?.center || { lat: 12.9716, lng: 77.5946 },
          serviceRadiusKm: 6,
          serviceablePincodes: [enquiry.pincode],
          prepTimeMinutes: 15,
          verificationStatus: 'VERIFIED',
          isActive: true,
        });

        // Seed starter inventory SKUs from existing catalog so dashboard is immediately actionable
        const sampleProducts = await Product.find({ isActive: true }).limit(24).lean();
        const starterInv = [];
        for (const p of sampleProducts) {
          const v = p.variants?.[0];
          if (!v) continue;
          starterInv.push({
            storeId: storeDoc._id,
            productId: p._id,
            variantSku: v.sku,
            availableQty: 25,
            reservedQty: 0,
            lowStockThreshold: 6,
            mrpPaise: v.mrpPaise,
            sellingPricePaise: v.sellingPricePaise,
            isAvailable: true,
            aisle: 'A1',
          });
        }
        if (starterInv.length > 0) {
          await Inventory.insertMany(starterInv, { ordered: false }).catch(() => {});
        }
      } else {
        storeDoc.verificationStatus = 'VERIFIED';
        storeDoc.isActive = true;
        await storeDoc.save();
      }
      enquiry.linkedStoreId = storeDoc._id as any;
      provisionedStore = { id: String(storeDoc._id), name: storeDoc.name, code: storeDoc.code };

      // 2. Provision or link STORE_MANAGER User (prevent duplicates!)
      let existingUser = enquiry.linkedUserId
        ? await User.findById(enquiry.linkedUserId)
        : await User.findOne({ $or: [{ email: enquiry.email }, { phone: enquiry.phone }] });

      const requestedPw = typeof req.body.password === 'string' && req.body.password.trim() ? req.body.password.trim() : '';
      if (requestedPw && (requestedPw.length < 8 || !/[A-Za-z]/.test(requestedPw) || !/[0-9]/.test(requestedPw))) {
        throw new AppError('Password must be at least 8 characters and include both a letter and a number.', 400);
      }

      if (!existingUser) {
        const newPw = requestedPw || `GS@${crypto.randomBytes(4).toString('hex')}`;
        tempPasswordIssued = newPw;
        const passwordHash = await bcrypt.hash(newPw, 10);
        existingUser = await User.create({
          name: enquiry.ownerName,
          email: enquiry.email,
          phone: enquiry.phone,
          passwordHash,
          role: 'STORE_MANAGER',
          storeId: storeDoc._id,
          isEmailVerified: true,
          isPhoneVerified: true,
          isActive: true,
        });
      } else {
        if (existingUser.role === 'CUSTOMER') existingUser.role = 'STORE_MANAGER';
        existingUser.storeId = storeDoc._id as any;
        existingUser.isActive = true;
        if (requestedPw) {
          existingUser.passwordHash = await bcrypt.hash(requestedPw, 10);
          tempPasswordIssued = requestedPw;
        }
        await existingUser.save();
      }

      storeDoc.ownerId = existingUser._id as any;
      await storeDoc.save();

      await StoreEmployee.findOneAndUpdate(
        { storeId: storeDoc._id, userId: existingUser._id },
        { role: 'STORE_MANAGER', shift: 'Morning', isActive: true },
        { upsert: true }
      );

      enquiry.linkedUserId = existingUser._id as any;
      provisionedUser = { id: String(existingUser._id), email: existingUser.email, role: existingUser.role };

      await createNotification({
        userId: String(existingUser._id),
        title: `Store Approved: ${storeDoc.name}`,
        message: `Your store (${storeDoc.code}) is verified. Sign in at http://localhost:5174 to manage inventory and orders.`,
        type: 'SYSTEM',
      });
    }

    await enquiry.save();
    await writeAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: `STORE_ENQUIRY_${status}`,
      entity: 'StorePartnerEnquiry',
      entityId: String(enquiry._id),
      metadata: { storeName: enquiry.storeName, status, provisionedStoreId: provisionedStore?.id },
      ipAddress: req.ip,
    });

    const populated = await StorePartnerEnquiry.findById(enquiry._id)
      .populate('linkedStoreId', 'name code verificationStatus isActive')
      .lean();

    res.json({
      success: true,
      data: {
        enquiry: populated,
        provisionedStore,
        provisionedUser,
        loginUrl: 'http://localhost:5174',
        ...(tempPasswordIssued ? { tempOnboardingPassword: tempPasswordIssued } : {}),
      },
    });
  })
);

adminRecruitmentRouter.post(
  '/store-enquiries/:id/set-password',
  authorize('SUPER_ADMIN', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const password = String(req.body.password || '');
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      throw new AppError('Password must be at least 8 characters and include both a letter and a number.', 400);
    }
    const enquiry = await StorePartnerEnquiry.findById(req.params.id);
    if (!enquiry) throw new AppError('Store enquiry not found', 404);
    if (!['APPROVED', 'ONBOARDING'].includes(enquiry.status)) {
      throw new AppError('Approve the store enquiry before setting its login password.', 409);
    }
    const user = enquiry.linkedUserId
      ? await User.findById(enquiry.linkedUserId)
      : await User.findOne({ $or: [{ email: enquiry.email }, { phone: enquiry.phone }] });
    if (!user) throw new AppError('Linked store manager account not found.', 404);
    user.passwordHash = await bcrypt.hash(password, 10);
    user.isActive = true;
    await user.save();

    await writeAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'ADMIN_STORE_PASSWORD_RESET',
      entity: 'StorePartnerEnquiry',
      entityId: String(enquiry._id),
      metadata: { targetEmail: user.email },
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: `Password updated for ${user.email}. Sign in at http://localhost:5174.`,
      data: { email: user.email, loginUrl: 'http://localhost:5174' },
    });
  })
);
