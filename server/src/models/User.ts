import mongoose, { Schema, type Types } from 'mongoose';
import { USER_ROLES, ADDRESS_LABELS, SUBSTITUTION_PREFERENCES, type UserRole, type AddressLabel, type SubstitutionPreference } from '@grocdash/shared-types';

export interface IUser {
  name: string;
  email: string;
  phone?: string;
  passwordHash: string;
  role: UserRole;
  avatarUrl?: string;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  isActive: boolean;
  storeId?: Types.ObjectId;
  refreshTokens: string[];
  passwordResetToken?: string;
  passwordResetExpiresAt?: Date;
  phoneOtp?: string;
  phoneOtpExpiresAt?: Date;
  phoneOtpAttempts?: number;
  failedLoginAttempts?: number;
  lockUntil?: Date;
  mfaEnabled?: boolean;
  dietaryPreferences: string[];
  substitutionPreference?: SubstitutionPreference;
  recentSearches: string[];
  riderProfile?: {
    vehicleType: 'BIKE' | 'SCOOTER' | 'CYCLE' | 'EV';
    vehicleNumber?: string;
    licenseNumber?: string;
    aadhaarLast4?: string;
    verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
    isOnline: boolean;
    currentLocation?: { lat: number; lng: number; updatedAt: Date };
    activeOrderId?: Types.ObjectId;
    rating: number;
    totalDeliveries: number;
    earningsPaise: number;
  };
  deletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    phone: { type: String, sparse: true, unique: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: USER_ROLES, default: 'CUSTOMER', index: true },
    avatarUrl: String,
    isEmailVerified: { type: Boolean, default: false },
    isPhoneVerified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', index: true },
    refreshTokens: { type: [String], default: [], select: false },
    passwordResetToken: { type: String, select: false },
    passwordResetExpiresAt: { type: Date, select: false },
    phoneOtp: { type: String, select: false },
    phoneOtpExpiresAt: { type: Date, select: false },
    phoneOtpAttempts: { type: Number, default: 0, select: false },
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, select: false },
    mfaEnabled: { type: Boolean, default: false },
    dietaryPreferences: { type: [String], default: [] },
    substitutionPreference: { type: String, enum: SUBSTITUTION_PREFERENCES, default: 'SIMILAR_BRAND' },
    recentSearches: { type: [String], default: [] },
    riderProfile: {
      vehicleType: { type: String, enum: ['BIKE', 'SCOOTER', 'CYCLE', 'EV'], default: 'EV' },
      vehicleNumber: String,
      licenseNumber: String,
      aadhaarLast4: String,
      verificationStatus: { type: String, enum: ['PENDING', 'VERIFIED', 'REJECTED'], default: 'PENDING' },
      isOnline: { type: Boolean, default: false, index: true },
      currentLocation: {
        lat: Number,
        lng: Number,
        updatedAt: Date,
      },
      activeOrderId: { type: Schema.Types.ObjectId, ref: 'Order' },
      rating: { type: Number, default: 4.8 },
      totalDeliveries: { type: Number, default: 0 },
      earningsPaise: { type: Number, default: 0 },
    },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export interface IAddress {
  userId: Types.ObjectId;
  label: AddressLabel;
  recipientName?: string;
  phone?: string;
  line1: string;
  line2?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  location: { lat: number; lng: number };
  isDefault: boolean;
  deletedAt?: Date | null;
}

const AddressSchema = new Schema<IAddress>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    label: { type: String, enum: ADDRESS_LABELS, default: 'HOME' },
    recipientName: String,
    phone: String,
    line1: { type: String, required: true, trim: true },
    line2: String,
    landmark: String,
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, index: true },
    location: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },
    isDefault: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>('User', UserSchema);
export const Address = mongoose.model<IAddress>('Address', AddressSchema);
