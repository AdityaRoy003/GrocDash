import mongoose, { Schema, type Types } from 'mongoose';

export const APPLICATION_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'PENDING_REVIEW',
  'DOCUMENT_VERIFICATION',
  'APPROVED',
  'REJECTED',
  'ADDITIONAL_INFORMATION_REQUIRED',
  'ONBOARDING',
  'ACTIVE',
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const DOCUMENT_TYPES = [
  'PROFILE_PHOTO',
  'IDENTITY_PROOF',
  'ADDRESS_PROOF',
  'DRIVING_LICENCE',
  'VEHICLE_RC',
  'INSURANCE',
  'BANK_PROOF',
] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export interface IApplicationDocument {
  docId: string;
  type: DocumentType;
  originalName: string;
  storedFilename: string;
  mimeType: string;
  sizeBytes: number;
  verified: boolean;
  uploadedAt: Date;
}

export interface IDeliveryPartnerApplication {
  applicantId: string;
  trackingTokenHash: string;
  fullName: string;
  dateOfBirth: string;
  email: string;
  phone: string;
  gender?: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  vehicleDetails: {
    vehicleType: 'EV' | 'SCOOTER' | 'BIKE' | 'CYCLE';
    registrationNumber?: string;
    ownershipType: 'OWNED' | 'RENTED' | 'LEASED';
    preferredArea: string;
  };
  drivingLicence?: {
    numberEncrypted?: string;
    last4?: string;
  };
  availability: {
    preferredWorkingHours: string;
    employmentType: 'FULL_TIME' | 'PART_TIME' | 'FLEXIBLE';
    preferredServiceArea: string;
    availableDays: string[];
  };
  documents: IApplicationDocument[];
  bankDetails?: {
    accountHolderName?: string;
    bankName?: string;
    accountNumberEncrypted?: string;
    accountLast4?: string;
    ifscCode?: string;
  };
  consent: {
    termsAccepted: boolean;
    privacyAccepted: boolean;
    accuracyDeclared: boolean;
    acceptedAt: Date;
  };
  applicationStatus: ApplicationStatus;
  missingDocuments: DocumentType[];
  verificationNotes?: string;
  rejectionReason?: string;
  onboardingInstructions?: string;
  statusHistory: Array<{
    status: ApplicationStatus;
    note?: string;
    timestamp: Date;
    actorId?: Types.ObjectId;
  }>;
  linkedUserId?: Types.ObjectId;
  submittedAt?: Date;
  reviewedAt?: Date;
  reviewedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const DocumentSchema = new Schema<IApplicationDocument>(
  {
    docId: { type: String, required: true },
    type: { type: String, enum: DOCUMENT_TYPES, required: true },
    originalName: { type: String, required: true },
    storedFilename: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    verified: { type: Boolean, default: false },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const DeliveryPartnerApplicationSchema = new Schema<IDeliveryPartnerApplication>(
  {
    applicantId: { type: String, required: true, unique: true, index: true },
    trackingTokenHash: { type: String, required: true, select: false },
    fullName: { type: String, required: true, trim: true, maxlength: 100 },
    dateOfBirth: { type: String, required: true },
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    phone: { type: String, required: true, trim: true, index: true },
    gender: String,
    address: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true, index: true },
    state: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, index: true },
    vehicleDetails: {
      vehicleType: { type: String, enum: ['EV', 'SCOOTER', 'BIKE', 'CYCLE'], default: 'EV' },
      registrationNumber: String,
      ownershipType: { type: String, enum: ['OWNED', 'RENTED', 'LEASED'], default: 'OWNED' },
      preferredArea: { type: String, default: '' },
    },
    drivingLicence: {
      numberEncrypted: { type: String, select: false },
      last4: String,
    },
    availability: {
      preferredWorkingHours: { type: String, default: 'Morning & Evening' },
      employmentType: { type: String, enum: ['FULL_TIME', 'PART_TIME', 'FLEXIBLE'], default: 'FLEXIBLE' },
      preferredServiceArea: { type: String, default: '' },
      availableDays: { type: [String], default: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] },
    },
    documents: { type: [DocumentSchema], default: [] },
    bankDetails: {
      accountHolderName: String,
      bankName: String,
      accountNumberEncrypted: { type: String, select: false },
      accountLast4: String,
      ifscCode: String,
    },
    consent: {
      termsAccepted: { type: Boolean, default: false },
      privacyAccepted: { type: Boolean, default: false },
      accuracyDeclared: { type: Boolean, default: false },
      acceptedAt: { type: Date, default: Date.now },
    },
    applicationStatus: { type: String, enum: APPLICATION_STATUSES, default: 'PENDING_REVIEW', index: true },
    missingDocuments: { type: [String], default: [] },
    verificationNotes: String,
    rejectionReason: String,
    onboardingInstructions: String,
    statusHistory: [
      {
        status: { type: String, enum: APPLICATION_STATUSES, required: true },
        note: String,
        timestamp: { type: Date, default: Date.now },
        actorId: { type: Schema.Types.ObjectId, ref: 'User' },
      },
    ],
    linkedUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    submittedAt: { type: Date, default: Date.now },
    reviewedAt: Date,
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

DeliveryPartnerApplicationSchema.index({ createdAt: -1 });

const StorePartnerEnquirySchema = new Schema(
  {
    storeName: { type: String, required: true, trim: true },
    ownerName: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, trim: true },
    storeType: { type: String, enum: ['KIRANA', 'SUPERMARKET', 'ORGANIC', 'DARK_STORE', 'OTHER'], default: 'KIRANA' },
    message: String,
    status: {
      type: String,
      enum: ['NEW', 'CONTACTED', 'VERIFIED', 'APPROVED', 'ONBOARDING', 'REJECTED', 'CLOSED'],
      default: 'NEW',
      index: true,
    },
    verificationNotes: String,
    rejectionReason: String,
    linkedStoreId: { type: Schema.Types.ObjectId, ref: 'Store' },
    linkedUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: Date,
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const DeliveryPartnerApplication = mongoose.model<IDeliveryPartnerApplication>(
  'DeliveryPartnerApplication',
  DeliveryPartnerApplicationSchema
);
export const StorePartnerEnquiry = mongoose.model('StorePartnerEnquiry', StorePartnerEnquirySchema);
