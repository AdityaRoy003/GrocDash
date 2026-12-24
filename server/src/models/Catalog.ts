import mongoose, { Schema, type Types } from 'mongoose';

export interface ICategory {
  name: string;
  slug: string;
  description?: string;
  icon: string;
  color: string;
  image?: string;
  parentId?: Types.ObjectId | null;
  sortOrder: number;
  isActive: boolean;
}

const CategorySchema = new Schema<ICategory>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true },
    description: String,
    icon: { type: String, default: '🛍️' },
    color: { type: String, default: '#E6F4E1' },
    image: String,
    parentId: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export interface IBrand {
  name: string;
  slug: string;
  logo?: string;
  description?: string;
  isActive: boolean;
}

const BrandSchema = new Schema<IBrand>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true },
    logo: String,
    description: String,
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export interface IProductVariant {
  sku: string;
  label: string;
  weightGrams: number;
  mrpPaise: number;
  sellingPricePaise: number;
  isDefault?: boolean;
}

export interface IProduct {
  name: string;
  slug: string;
  description: string;
  shortDescription?: string;
  categoryId: Types.ObjectId;
  subcategory?: string;
  brandId: Types.ObjectId;
  images: string[];
  tags: string[];
  searchKeywords: string[];
  unitLabel: string;
  mrpPaise: number;
  sellingPricePaise: number;
  taxPercent: number;
  variants: IProductVariant[];
  nutrition?: Record<string, string>;
  dietaryTags: string[];
  shelfLifeDays: number;
  isFeatured: boolean;
  isTrending: boolean;
  isBestseller: boolean;
  has3DModel: boolean;
  model3DType?: 'milk' | 'juice' | 'chips' | 'apple' | 'avocado' | 'coffee' | 'box' | 'bag';
  rating: number;
  reviewCount: number;
  replenishmentDays?: number;
  isActive: boolean;
  deletedAt?: Date | null;
}

const ProductVariantSchema = new Schema<IProductVariant>(
  {
    sku: { type: String, required: true },
    label: { type: String, required: true },
    weightGrams: { type: Number, required: true, min: 1 },
    mrpPaise: { type: Number, required: true, min: 0 },
    sellingPricePaise: { type: Number, required: true, min: 0 },
    isDefault: { type: Boolean, default: false },
  },
  { _id: false }
);

const ProductSchema = new Schema<IProduct>(
  {
    name: { type: String, required: true, trim: true, index: true },
    slug: { type: String, required: true, unique: true, lowercase: true },
    description: { type: String, required: true },
    shortDescription: String,
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    subcategory: String,
    brandId: { type: Schema.Types.ObjectId, ref: 'Brand', required: true, index: true },
    images: { type: [String], default: [] },
    tags: { type: [String], default: [], index: true },
    searchKeywords: { type: [String], default: [] },
    unitLabel: { type: String, required: true },
    mrpPaise: { type: Number, required: true, min: 0 },
    sellingPricePaise: { type: Number, required: true, min: 0, index: true },
    taxPercent: { type: Number, default: 0, min: 0, max: 28 },
    variants: { type: [ProductVariantSchema], default: [] },
    nutrition: { type: Map, of: String },
    dietaryTags: { type: [String], default: [], index: true },
    shelfLifeDays: { type: Number, default: 30 },
    isFeatured: { type: Boolean, default: false, index: true },
    isTrending: { type: Boolean, default: false, index: true },
    isBestseller: { type: Boolean, default: false, index: true },
    has3DModel: { type: Boolean, default: false },
    model3DType: { type: String, enum: ['milk', 'juice', 'chips', 'apple', 'avocado', 'coffee', 'box', 'bag'] },
    rating: { type: Number, default: 4.5, min: 0, max: 5 },
    reviewCount: { type: Number, default: 0 },
    replenishmentDays: { type: Number, default: 7 },
    isActive: { type: Boolean, default: true, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

ProductSchema.index({ name: 'text', description: 'text', tags: 'text', searchKeywords: 'text' });

export interface IInventory {
  storeId: Types.ObjectId;
  productId: Types.ObjectId;
  variantSku: string;
  availableQty: number;
  reservedQty: number;
  lowStockThreshold: number;
  mrpPaise: number;
  sellingPricePaise: number;
  isAvailable: boolean;
  aisle?: string;
}

const InventorySchema = new Schema<IInventory>(
  {
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', required: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    variantSku: { type: String, required: true },
    availableQty: { type: Number, required: true, min: 0, default: 0 },
    reservedQty: { type: Number, required: true, min: 0, default: 0 },
    lowStockThreshold: { type: Number, default: 8 },
    mrpPaise: { type: Number, required: true, min: 0 },
    sellingPricePaise: { type: Number, required: true, min: 0 },
    isAvailable: { type: Boolean, default: true },
    aisle: { type: String, default: 'A1' },
  },
  { timestamps: true }
);
InventorySchema.index({ storeId: 1, productId: 1, variantSku: 1 }, { unique: true });
InventorySchema.index({ storeId: 1, availableQty: 1 });

export interface IInventoryBatch {
  storeId: Types.ObjectId;
  productId: Types.ObjectId;
  variantSku: string;
  batchNumber: string;
  quantity: number;
  remainingQty: number;
  costPricePaise?: number;
  manufacturedAt?: Date;
  expiryDate?: Date;
}

const InventoryBatchSchema = new Schema<IInventoryBatch>(
  {
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    variantSku: { type: String, required: true },
    batchNumber: { type: String, required: true },
    quantity: { type: Number, required: true, min: 0 },
    remainingQty: { type: Number, required: true, min: 0 },
    costPricePaise: Number,
    manufacturedAt: Date,
    expiryDate: { type: Date, index: true },
  },
  { timestamps: true }
);

export interface IInventoryReservation {
  storeId: Types.ObjectId;
  productId: Types.ObjectId;
  variantSku: string;
  orderId?: Types.ObjectId;
  userId: Types.ObjectId;
  quantity: number;
  status: 'ACTIVE' | 'COMMITTED' | 'RELEASED' | 'EXPIRED';
  expiresAt: Date;
}

const InventoryReservationSchema = new Schema<IInventoryReservation>(
  {
    storeId: { type: Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    variantSku: { type: String, required: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    quantity: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ['ACTIVE', 'COMMITTED', 'RELEASED', 'EXPIRED'], default: 'ACTIVE', index: true },
    expiresAt: { type: Date, required: true, index: true },
  },
  { timestamps: true }
);

export const Category = mongoose.model<ICategory>('Category', CategorySchema);
export const Brand = mongoose.model<IBrand>('Brand', BrandSchema);
export const Product = mongoose.model<IProduct>('Product', ProductSchema);
export const Inventory = mongoose.model<IInventory>('Inventory', InventorySchema);
export const InventoryBatch = mongoose.model<IInventoryBatch>('InventoryBatch', InventoryBatchSchema);
export const InventoryReservation = mongoose.model<IInventoryReservation>('InventoryReservation', InventoryReservationSchema);
