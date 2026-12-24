import mongoose, { Schema, type Types } from 'mongoose';

export interface IRiderShiftLog {
  riderId: Types.ObjectId;
  status: 'ONLINE' | 'ON_BREAK' | 'OFFLINE';
  startedAt: Date;
  endedAt?: Date | null;
  durationMinutes: number;
}

const RiderShiftLogSchema = new Schema<IRiderShiftLog>(
  {
    riderId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: { type: String, enum: ['ONLINE', 'ON_BREAK', 'OFFLINE'], required: true, index: true },
    startedAt: { type: Date, default: Date.now, index: true },
    endedAt: { type: Date, default: null },
    durationMinutes: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export interface IRiderPayout {
  riderId: Types.ObjectId;
  orderId?: Types.ObjectId;
  deliveryId?: Types.ObjectId;
  amountPaise: number;
  basePayPaise: number;
  distancePayPaise: number;
  incentivePaise: number;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED';
  periodLabel: string;
  referenceId: string;
  paidAt?: Date;
}

const RiderPayoutSchema = new Schema<IRiderPayout>(
  {
    riderId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    deliveryId: { type: Schema.Types.ObjectId, ref: 'Delivery', index: true },
    amountPaise: { type: Number, required: true, min: 0 },
    basePayPaise: { type: Number, default: 0 },
    distancePayPaise: { type: Number, default: 0 },
    incentivePaise: { type: Number, default: 0 },
    status: { type: String, enum: ['PENDING', 'PROCESSING', 'COMPLETED'], default: 'PENDING', index: true },
    periodLabel: { type: String, required: true },
    referenceId: { type: String, required: true, unique: true },
    paidAt: Date,
  },
  { timestamps: true }
);

export interface IRiderIncentive {
  title: string;
  description: string;
  targetDeliveries: number;
  rewardPaise: number;
  period: 'DAILY' | 'WEEKLY';
  conditions: string;
  expiresAt: Date;
  isActive: boolean;
}

const RiderIncentiveSchema = new Schema<IRiderIncentive>(
  {
    title: { type: String, required: true },
    description: { type: String, required: true },
    targetDeliveries: { type: Number, required: true, min: 1 },
    rewardPaise: { type: Number, required: true, min: 0 },
    period: { type: String, enum: ['DAILY', 'WEEKLY'], default: 'DAILY' },
    conditions: { type: String, default: 'Completed deliveries verified with customer OTP.' },
    expiresAt: { type: Date, required: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const RiderShiftLog = mongoose.model<IRiderShiftLog>('RiderShiftLog', RiderShiftLogSchema);
export const RiderPayout = mongoose.model<IRiderPayout>('RiderPayout', RiderPayoutSchema);
export const RiderIncentive = mongoose.model<IRiderIncentive>('RiderIncentive', RiderIncentiveSchema);
