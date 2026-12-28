import mongoose, { Schema, type Types } from 'mongoose';

export interface IStoreSupplier {
  storeId: Types.ObjectId;
  name: string;
  contactName?: string;
  phone?: string;
  email?: string;
  gstNumber?: string;
  address?: string;
  categories: string[];
  paymentTerms: string;
  isActive: boolean;
}

const StoreSupplierSchema = new Schema<IStoreSupplier>(
  {
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    name: { type: String, required: true, trim: true },
    contactName: String,
    phone: String,
    email: String,
    gstNumber: String,
    address: String,
    categories: { type: [String], default: [] },
    paymentTerms: { type: String, default: 'Net 15' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export interface IStorePOItem {
  productId: Types.ObjectId;
  variantSku: string;
  name: string;
  qty: number;
  unitCostPaise: number;
  totalPaise: number;
  batchNumber?: string;
  expiryDate?: Date;
}

export interface IStorePurchaseOrder {
  storeId: Types.ObjectId;
  poNumber: string;
  supplierId: Types.ObjectId;
  items: IStorePOItem[];
  status: 'DRAFT' | 'APPROVED' | 'SENT' | 'RECEIVED' | 'CANCELLED';
  totalCostPaise: number;
  expectedDate?: Date;
  receivedAt?: Date;
  invoiceNumber?: string;
  notes?: string;
  createdBy?: Types.ObjectId;
}

const StorePurchaseOrderSchema = new Schema<IStorePurchaseOrder>(
  {
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    poNumber: { type: String, required: true, unique: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'StoreSupplier', required: true },
    items: [
      {
        productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
        variantSku: { type: String, required: true },
        name: { type: String, required: true },
        qty: { type: Number, required: true, min: 1 },
        unitCostPaise: { type: Number, required: true, min: 0 },
        totalPaise: { type: Number, required: true, min: 0 },
        batchNumber: String,
        expiryDate: Date,
      },
    ],
    status: {
      type: String,
      enum: ['DRAFT', 'APPROVED', 'SENT', 'RECEIVED', 'CANCELLED'],
      default: 'APPROVED',
      index: true,
    },
    totalCostPaise: { type: Number, required: true, min: 0 },
    expectedDate: Date,
    receivedAt: Date,
    invoiceNumber: String,
    notes: String,
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export interface IStockMovement {
  storeId: Types.ObjectId;
  productId: Types.ObjectId;
  variantSku: string;
  type: 'ADJUST' | 'PO_RECEIPT' | 'WRITEOFF' | 'BATCH_CREATE' | 'SALE' | 'RETURN' | 'TRANSFER_IN' | 'TRANSFER_OUT';
  delta: number;
  qtyAfter: number;
  reason: string;
  actorId?: Types.ObjectId;
  actorEmail?: string;
}

const StockMovementSchema = new Schema<IStockMovement>(
  {
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    variantSku: { type: String, required: true },
    type: {
      type: String,
      enum: ['ADJUST', 'PO_RECEIPT', 'WRITEOFF', 'BATCH_CREATE', 'SALE', 'RETURN', 'TRANSFER_IN', 'TRANSFER_OUT'],
      required: true,
    },
    delta: { type: Number, required: true },
    qtyAfter: { type: Number, required: true },
    reason: { type: String, default: 'Store update' },
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
    actorEmail: String,
  },
  { timestamps: true }
);
StockMovementSchema.index({ storeId: 1, createdAt: -1 });

export const StoreSupplier = mongoose.model<IStoreSupplier>('StoreSupplier', StoreSupplierSchema);
export const StorePurchaseOrder = mongoose.model<IStorePurchaseOrder>('StorePurchaseOrder', StorePurchaseOrderSchema);
export const StockMovement = mongoose.model<IStockMovement>('StockMovement', StockMovementSchema);
