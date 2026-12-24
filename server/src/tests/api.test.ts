import request from 'supertest';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import {
  User,
  Address,
  Store,
  Category,
  Brand,
  Product,
  Inventory,
  Coupon,
  Order,
  Payment,
  Delivery,
  Wallet,
  PlatformConfig,
  WebhookEvent,
  GroupCart,
  GroupCartMember,
} from '../models/index.js';

const TEST_DB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/grocdash_test';
const app = createApp();

let storeId: string;
let productId: string;
let variantSku: string;
let customer1Token: string;
let customer2Token: string;
let customer1AddrId: string;
let customer2AddrId: string;
let storeToken: string;
let riderToken: string;

beforeAll(async () => {
  await connectDB(TEST_DB_URI);
  await Promise.all([
    User.deleteMany({}),
    Address.deleteMany({}),
    Store.deleteMany({}),
    Category.deleteMany({}),
    Brand.deleteMany({}),
    Product.deleteMany({}),
    Inventory.deleteMany({}),
    Coupon.deleteMany({}),
    Order.deleteMany({}),
    Payment.deleteMany({}),
    Delivery.deleteMany({}),
    Wallet.deleteMany({}),
    PlatformConfig.deleteMany({}),
    WebhookEvent.deleteMany({}),
    GroupCart.deleteMany({}),
    GroupCartMember.deleteMany({}),
  ]);

  await PlatformConfig.create({ key: 'global', freeDeliveryThresholdPaise: 39900, defaultDeliveryFeePaise: 2500, platformFeePaise: 500 });
  const store = await Store.create({
    name: 'Test Dark Store',
    slug: 'test-dark-store',
    code: 'TST-01',
    phone: '+919999999999',
    email: 'store@test.in',
    address: { line1: '100 Ft Rd', city: 'Bengaluru', state: 'Karnataka', pincode: '560038' },
    location: { lat: 12.9719, lng: 77.6412 },
    serviceRadiusKm: 10,
    serviceablePincodes: ['560038'],
    prepTimeMinutes: 10,
    verificationStatus: 'VERIFIED',
    isActive: true,
  });
  storeId = String(store._id);

  const cat = await Category.create({ name: 'Dairy', slug: 'dairy', icon: '🥛', color: '#EFF6FF' });
  const brand = await Brand.create({ name: 'Amul', slug: 'amul' });
  const prod = await Product.create({
    name: 'Test Toned Milk',
    slug: 'test-toned-milk',
    description: 'Fresh milk for tests',
    categoryId: cat._id,
    brandId: brand._id,
    unitLabel: '1 L',
    mrpPaise: 8000,
    sellingPricePaise: 7000,
    tags: ['milk', 'daily-essential'],
    variants: [{ sku: 'TST-MILK-1L', label: '1 L', weightGrams: 1000, mrpPaise: 8000, sellingPricePaise: 7000, isDefault: true }],
  });
  productId = String(prod._id);
  variantSku = 'TST-MILK-1L';

  await Inventory.create({
    storeId: store._id,
    productId: prod._id,
    variantSku,
    availableQty: 10,
    reservedQty: 0,
    mrpPaise: 8000,
    sellingPricePaise: 7000,
    isAvailable: true,
  });

  await Coupon.create({
    code: 'SAVE10',
    description: '10% off',
    discountType: 'PERCENT',
    discountValue: 10,
    minOrderPaise: 5000,
    perUserLimit: 5,
    expiresAt: new Date(Date.now() + 86400_000 * 30),
    isActive: true,
  });

  // Register two customers
  const r1 = await request(app).post('/api/v1/auth/register').send({
    name: 'Customer One',
    email: 'c1@test.in',
    password: 'Password@123',
  });
  expect(r1.status).toBe(201);
  customer1Token = r1.body.data.accessToken;

  const r2 = await request(app).post('/api/v1/auth/register').send({
    name: 'Customer Two',
    email: 'c2@test.in',
    password: 'Password@123',
  });
  customer2Token = r2.body.data.accessToken;

  const a1 = await request(app).post('/api/v1/auth/addresses').set('Authorization', `Bearer ${customer1Token}`).send({
    label: 'HOME',
    line1: '12th Main Indiranagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560038',
    lat: 12.975,
    lng: 77.645,
  });
  customer1AddrId = a1.body.data._id;

  const a2 = await request(app).post('/api/v1/auth/addresses').set('Authorization', `Bearer ${customer2Token}`).send({
    label: 'HOME',
    line1: '14th Main Indiranagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560038',
    lat: 12.975,
    lng: 77.645,
  });
  customer2AddrId = a2.body.data._id;

  // Store manager & Rider
  const sReg = await request(app).post('/api/v1/auth/register').send({
    name: 'Store Mgr',
    email: 'sm@test.in',
    password: 'Password@123',
    role: 'STORE_MANAGER',
  });
  await User.findByIdAndUpdate(sReg.body.data.user.id, { storeId: store._id });
  const sLogin = await request(app).post('/api/v1/auth/login').send({ email: 'sm@test.in', password: 'Password@123' });
  storeToken = sLogin.body.data.accessToken;

  const rReg = await request(app).post('/api/v1/auth/register').send({
    name: 'Rider One',
    email: 'rider@test.in',
    password: 'Password@123',
    role: 'DELIVERY_PARTNER',
  });
  await User.findByIdAndUpdate(rReg.body.data.user.id, { 'riderProfile.verificationStatus': 'VERIFIED', 'riderProfile.isOnline': true });
  riderToken = rReg.body.data.accessToken;
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await disconnectDB();
});

describe('GrocDash Backend Core Flows & Security', () => {
  test('RBAC prevents customer from accessing admin & store routes', async () => {
    const adminRes = await request(app).get('/api/v1/admin/overview').set('Authorization', `Bearer ${customer1Token}`);
    expect(adminRes.status).toBe(403);
    const storeRes = await request(app).get('/api/v1/store/orders').set('Authorization', `Bearer ${customer1Token}`);
    expect(storeRes.status).toBe(403);
  });

  test('Catalogue search and server-side cart coupon calculation', async () => {
    const search = await request(app).get('/api/v1/products?q=milk');
    expect(search.status).toBe(200);
    expect(search.body.data.length).toBe(1);

    const add = await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({ productId, variantSku, quantity: 2, storeId });
    expect(add.status).toBe(201);
    expect(add.body.data.subtotalPaise).toBe(14000);

    const coupon = await request(app)
      .post('/api/v1/cart/coupon')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({ code: 'SAVE10' });
    expect(coupon.status).toBe(200);
    expect(coupon.body.data.couponDiscountPaise).toBe(1400);
  });

  test('End-to-end order lifecycle: checkout -> store pack -> rider OTP delivery', async () => {
    const checkout = await request(app)
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({ addressId: customer1AddrId, paymentMethod: 'COD' });
    expect(checkout.status).toBe(201);
    const orderId = checkout.body.data.order._id;
    const otp = checkout.body.data.order.deliveryOtp;

    // Store accepts -> picks -> packs
    expect((await request(app).post(`/api/v1/store/orders/${orderId}/status`).set('Authorization', `Bearer ${storeToken}`).send({ status: 'ACCEPTED' })).status).toBe(200);
    expect((await request(app).post(`/api/v1/store/orders/${orderId}/status`).set('Authorization', `Bearer ${storeToken}`).send({ status: 'PICKING' })).status).toBe(200);
    expect((await request(app).post(`/api/v1/store/orders/${orderId}/status`).set('Authorization', `Bearer ${storeToken}`).send({ status: 'PACKED' })).status).toBe(200);

    // Rider finds offered job, accepts, picks up, verifies OTP
    const offered = await request(app).get('/api/v1/delivery/assignments').set('Authorization', `Bearer ${riderToken}`);
    const delivery = offered.body.data.offered.find((d: any) => String(d.orderId._id) === orderId);
    expect(delivery).toBeTruthy();

    expect((await request(app).post(`/api/v1/delivery/assignments/${delivery._id}/accept`).set('Authorization', `Bearer ${riderToken}`)).status).toBe(200);
    expect((await request(app).post(`/api/v1/delivery/assignments/${delivery._id}/pickup`).set('Authorization', `Bearer ${riderToken}`)).status).toBe(200);

    // Wrong OTP rejected
    expect((await request(app).post(`/api/v1/delivery/assignments/${delivery._id}/complete`).set('Authorization', `Bearer ${riderToken}`).send({ otp: '0000' })).status).toBe(400);

    // Correct OTP succeeds
    const done = await request(app).post(`/api/v1/delivery/assignments/${delivery._id}/complete`).set('Authorization', `Bearer ${riderToken}`).send({ otp });
    expect(done.status).toBe(200);
  });

  test('Scenario 7: Two customers race for the final unit — only ONE succeeds', async () => {
    await Inventory.findOneAndUpdate({ storeId, productId, variantSku }, { availableQty: 1, reservedQty: 0 });
    await request(app).post('/api/v1/cart/items').set('Authorization', `Bearer ${customer1Token}`).send({ productId, variantSku, quantity: 1, storeId });
    await request(app).post('/api/v1/cart/items').set('Authorization', `Bearer ${customer2Token}`).send({ productId, variantSku, quantity: 1, storeId });

    const [c1, c2] = await Promise.all([
      request(app).post('/api/v1/orders/checkout').set('Authorization', `Bearer ${customer1Token}`).send({ addressId: customer1AddrId, paymentMethod: 'COD' }),
      request(app).post('/api/v1/orders/checkout').set('Authorization', `Bearer ${customer2Token}`).send({ addressId: customer2AddrId, paymentMethod: 'COD' }),
    ]);

    const statuses = [c1.status, c2.status].sort();
    expect(statuses).toEqual([201, 409]);
  });

  test('Scenario 8: Duplicate signed payment webhook is processed idempotently', async () => {
    const payload = JSON.stringify({ eventId: 'evt_dup_test_001', event: 'payment.captured', payload: { payment: { entity: {} } } });
    const sig = crypto.createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET).update(payload).digest('hex');

    const w1 = await request(app).post('/api/v1/orders/payments/webhook').set('Content-Type', 'application/json').set('x-razorpay-signature', sig).send(payload);
    expect(w1.status).toBe(200);
    expect(w1.body.data.processed).toBe(true);

    const w2 = await request(app).post('/api/v1/orders/payments/webhook').set('Content-Type', 'application/json').set('x-razorpay-signature', sig).send(payload);
    expect(w2.status).toBe(200);
    expect(w2.body.data.duplicate).toBe(true);
  });

  test('Scenario 5: AI Shopping Assistant returns only real DB products within budget', async () => {
    await Inventory.findOneAndUpdate({ storeId, productId, variantSku }, { availableQty: 20 });
    const ai = await request(app)
      .post('/api/v1/ai/chat')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({ message: 'I need milk under Rs 500', storeId });
    expect(ai.status).toBe(200);
    expect(ai.body.data.suggestedProducts.length).toBeGreaterThan(0);
    expect(ai.body.data.totalEstimatedPaise).toBeLessThanOrEqual(50000);
  });

  test('Scenario 6: Group Cart collaborative shopping between two customers', async () => {
    const gc = await request(app).post('/api/v1/group-carts').set('Authorization', `Bearer ${customer1Token}`).send({ name: 'Flatmates Cart', budgetPaise: 100000 });
    expect(gc.status).toBe(201);
    const { _id: gcId, inviteCode } = gc.body.data;

    const join = await request(app).post('/api/v1/group-carts/join').set('Authorization', `Bearer ${customer2Token}`).send({ inviteCode });
    expect(join.status).toBe(200);

    const add = await request(app).post(`/api/v1/group-carts/${gcId}/items`).set('Authorization', `Bearer ${customer2Token}`).send({ productId, variantSku, quantity: 2 });
    expect(add.status).toBe(200);
    expect(add.body.data.totalPaise).toBe(14000);

    // Non-owner cannot checkout
    const nonOwner = await request(app).post(`/api/v1/group-carts/${gcId}/move-to-checkout`).set('Authorization', `Bearer ${customer2Token}`);
    expect(nonOwner.status).toBe(403);
  });
});
