import mongoose, { Schema, type Types } from 'mongoose';

export interface IStore {
  name: string;
  slug: string;
  code: string;
  ownerId?: Types.ObjectId;
  phone: string;
  email: string;
  address: {
    line1: string;
    city: string;
    state: string;
    pincode: string;
  };
  location: { lat: number; lng: number };
  serviceRadiusKm: number;
  serviceablePincodes: string[];
  prepTimeMinutes: number;
  maxConcurrentOrders: number;
  currentActiveOrders: number;
  operatingHours: { open: string; close: string; is24x7?: boolean };
  verificationStatus: 'PENDING' | 'VERIFIED' | 'SUSPENDED';
  isActive: boolean;
  rating: number;
  commissionPercent: number;
  gstNumber?: string;
  fssaiLicense?: string;
  createdAt: Date;
}

const StoreSchema = new Schema<IStore>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true },
    code: { type: String, required: true, unique: true, uppercase: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User' },
    phone: { type: String, required: true },
    email: { type: String, required: true, lowercase: true },
    address: {
      line1: { type: String, required: true },
      city: { type: String, required: true, index: true },
      state: { type: String, required: true },
      pincode: { type: String, required: true, index: true },
    },
    location: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },
    serviceRadiusKm: { type: Number, default: 6, min: 0.5, max: 50 },
    serviceablePincodes: { type: [String], default: [], index: true },
    prepTimeMinutes: { type: Number, default: 12, min: 2, max: 120 },
    maxConcurrentOrders: { type: Number, default: 40 },
    currentActiveOrders: { type: Number, default: 0 },
    operatingHours: {
      open: { type: String, default: '06:00' },
      close: { type: String, default: '23:30' },
      is24x7: { type: Boolean, default: false },
    },
    verificationStatus: { type: String, enum: ['PENDING', 'VERIFIED', 'SUSPENDED'], default: 'PENDING', index: true },
    isActive: { type: Boolean, default: true, index: true },
    rating: { type: Number, default: 4.6 },
    commissionPercent: { type: Number, default: 8 },
    gstNumber: String,
    fssaiLicense: String,
  },
  { timestamps: true }
);

export interface IStoreEmployee {
  storeId: Types.ObjectId;
  userId: Types.ObjectId;
  role: 'STORE_MANAGER' | 'STORE_STAFF';
  shift?: string;
  isActive: boolean;
}

const StoreEmployeeSchema = new Schema<IStoreEmployee>(
  {
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    role: { type: String, enum: ['STORE_MANAGER', 'STORE_STAFF'], default: 'STORE_STAFF' },
    shift: { type: String, default: 'Morning' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
StoreEmployeeSchema.index({ storeId: 1, userId: 1 }, { unique: true });

export interface IDeliveryZone {
  name: string;
  city: string;
  state: string;
  pincodes: string[];
  center: { lat: number; lng: number };
  radiusKm: number;
  baseDeliveryFeePaise: number;
  freeDeliveryThresholdPaise: number;
  platformFeePaise: number;
  surgeMultiplier: number;
  isActive: boolean;
}

const DeliveryZoneSchema = new Schema<IDeliveryZone>(
  {
    name: { type: String, required: true, trim: true },
    city: { type: String, required: true, index: true },
    state: { type: String, required: true },
    pincodes: { type: [String], default: [], index: true },
    center: { lat: { type: Number, required: true }, lng: { type: Number, required: true } },
    radiusKm: { type: Number, default: 8 },
    baseDeliveryFeePaise: { type: Number, default: 2500 },
    freeDeliveryThresholdPaise: { type: Number, default: 39900 },
    platformFeePaise: { type: Number, default: 500 },
    surgeMultiplier: { type: Number, default: 1.0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Store = mongoose.model<IStore>('Store', StoreSchema);
export const StoreEmployee = mongoose.model<IStoreEmployee>('StoreEmployee', StoreEmployeeSchema);
export const DeliveryZone = mongoose.model<IDeliveryZone>('DeliveryZone', DeliveryZoneSchema);
