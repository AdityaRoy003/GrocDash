import request from 'supertest';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { createApp } from '../app.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { User, DeliveryPartnerApplication, StorePartnerEnquiry } from '../models/index.js';

const TEST_DB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/grocdash_recruit_test';
const app = createApp();

let adminToken: string;
let customerToken: string;
let applicantId: string;
let trackingToken: string;
let applicationMongoId: string;
let uploadedDocId: string;

beforeAll(async () => {
  await connectDB(TEST_DB_URI);
  await Promise.all([
    User.deleteMany({}),
    DeliveryPartnerApplication.deleteMany({}),
    StorePartnerEnquiry.deleteMany({}),
  ]);

  const hash = await bcrypt.hash('Password@123', 10);
  await User.create({ name: 'Super Admin', email: 'sa@test.in', passwordHash: hash, role: 'SUPER_ADMIN', isEmailVerified: true });
  await User.create({ name: 'Normal Customer', email: 'cust@test.in', passwordHash: hash, role: 'CUSTOMER', isEmailVerified: true });

  const adminLogin = await request(app).post('/api/v1/auth/login').send({ email: 'sa@test.in', password: 'Password@123' });
  adminToken = adminLogin.body.data.accessToken;
  const custLogin = await request(app).post('/api/v1/auth/login').send({ email: 'cust@test.in', password: 'Password@123' });
  customerToken = custLogin.body.data.accessToken;
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await disconnectDB();
});

describe('Delivery Partner Recruitment & Security', () => {
  test('Public applicant submits application (encrypted bank/licence, masked output)', async () => {
    const res = await request(app).post('/api/delivery-partner/apply').send({
      fullName: 'Arjun Kumar',
      dateOfBirth: '1997-04-12',
      email: 'arjun.rider@test.in',
      phone: '9876543210',
      address: '10, Indiranagar 2nd Stage',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560038',
      vehicleDetails: { vehicleType: 'EV', registrationNumber: 'KA03EV9999', ownershipType: 'OWNED', preferredArea: 'Indiranagar' },
      drivingLicenceNumber: 'KA0320200012345',
      availability: { preferredWorkingHours: 'Morning', employmentType: 'FLEXIBLE', preferredServiceArea: 'Indiranagar', availableDays: ['Mon', 'Tue', 'Wed'] },
      bankDetails: { accountHolderName: 'Arjun Kumar', bankName: 'HDFC', accountNumber: '50100234567890', ifscCode: 'HDFC0001234' },
      consent: { termsAccepted: true, privacyAccepted: true, accuracyDeclared: true },
    });
    expect(res.status).toBe(201);
    applicantId = res.body.data.applicantId;
    trackingToken = res.body.data.trackingToken;
    applicationMongoId = res.body.data.application._id;

    expect(res.body.data.application.applicationStatus).toBe('PENDING_REVIEW');
    expect(res.body.data.application.bankDetailsMasked.accountNumberMasked).toBe('********7890');
    expect(res.body.data.application.phoneMasked).toContain('3210');

    // Duplicate active application blocked
    const dup = await request(app).post('/api/delivery-partner/apply').send({
      fullName: 'Arjun Kumar',
      dateOfBirth: '1997-04-12',
      email: 'arjun.rider@test.in',
      phone: '9876543210',
      address: '10, Indiranagar 2nd Stage',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560038',
      vehicleDetails: { vehicleType: 'EV', ownershipType: 'OWNED' },
      availability: { preferredWorkingHours: 'Morning', employmentType: 'FLEXIBLE', availableDays: ['Mon'] },
      consent: { termsAccepted: true, privacyAccepted: true, accuracyDeclared: true },
    });
    expect(dup.status).toBe(409);
  });

  test('Predictable ID alone cannot access application status; valid token succeeds', async () => {
    const noToken = await request(app).get(`/api/delivery-partner/application-status?applicantId=${applicantId}`);
    expect(noToken.status).toBe(401);

    const badToken = await request(app).get(`/api/delivery-partner/application-status?applicantId=${applicantId}&token=wrong-token-123`);
    expect(badToken.status).toBe(403);

    const good = await request(app).get(`/api/delivery-partner/application-status?applicantId=${applicantId}&token=${trackingToken}`);
    expect(good.status).toBe(200);
    expect(good.body.data.applicantId).toBe(applicantId);
  });

  test('Secure private document upload works and rejects unauthorized downloads', async () => {
    const fakePdf = Buffer.from('%PDF-1.4\n% GrocDash test document\n');
    const up = await request(app)
      .post('/api/delivery-partner/upload-document')
      .field('applicantId', applicantId)
      .field('trackingToken', trackingToken)
      .field('docType', 'DRIVING_LICENCE')
      .attach('file', fakePdf, { filename: 'licence.pdf', contentType: 'application/pdf' });
    expect(up.status).toBe(201);
    uploadedDocId = up.body.data.docId;

    // Unauthorized visitor blocked
    const unauth = await request(app).get(`/api/admin/delivery-partner/applications/${applicationMongoId}/documents/${uploadedDocId}`);
    expect(unauth.status).toBe(401);

    // Customer blocked (403)
    const cust = await request(app)
      .get(`/api/admin/delivery-partner/applications/${applicationMongoId}/documents/${uploadedDocId}`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(cust.status).toBe(403);

    // Admin authorized (200)
    const adminDoc = await request(app)
      .get(`/api/admin/delivery-partner/applications/${applicationMongoId}/documents/${uploadedDocId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminDoc.status).toBe(200);
  });

  test('Admin requests correction -> applicant re-uploads -> status returns to DOCUMENT_VERIFICATION', async () => {
    const corr = await request(app)
      .post(`/api/admin/delivery-partner/applications/${applicationMongoId}/request-correction`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ missingDocuments: ['PROFILE_PHOTO'], notes: 'Upload a clearer selfie' });
    expect(corr.status).toBe(200);
    expect(corr.body.data.applicationStatus).toBe('ADDITIONAL_INFORMATION_REQUIRED');

    const imgBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const reup = await request(app)
      .post('/api/delivery-partner/upload-document')
      .field('applicantId', applicantId)
      .field('trackingToken', trackingToken)
      .field('docType', 'PROFILE_PHOTO')
      .attach('file', imgBuf, { filename: 'photo.png', contentType: 'image/png' });
    expect(reup.status).toBe(201);
    expect(reup.body.data.applicationStatus).toBe('DOCUMENT_VERIFICATION');
  });

  test('Admin approves -> provisions DELIVERY_PARTNER account who can access delivery dashboard', async () => {
    const approve = await request(app)
      .patch(`/api/admin/delivery-partner/applications/${applicationMongoId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED', notes: 'All checks passed' });
    expect(approve.status).toBe(200);
    expect(approve.body.data.provisionedUser.role).toBe('DELIVERY_PARTNER');
    const tempPassword = approve.body.data.tempOnboardingPassword;
    expect(tempPassword).toBeTruthy();

    // Provisioned partner logs in and accesses /api/v1/delivery/profile
    const login = await request(app).post('/api/v1/auth/login').send({ email: 'arjun.rider@test.in', password: tempPassword });
    expect(login.status).toBe(200);
    const riderProfile = await request(app).get('/api/v1/delivery/profile').set('Authorization', `Bearer ${login.body.data.accessToken}`);
    expect(riderProfile.status).toBe(200);
    expect(riderProfile.body.data.riderProfile.verificationStatus).toBe('VERIFIED');
  });

  test('Approving application for an existing CUSTOMER safely upgrades role without CastError', async () => {
    const applyExisting = await request(app).post('/api/delivery-partner/apply').send({
      fullName: 'Normal Customer',
      dateOfBirth: '1996-02-10',
      email: 'cust@test.in',
      phone: '9876543215',
      address: '22, Koramangala 4th Block',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560034',
      vehicleDetails: { vehicleType: 'SCOOTER', registrationNumber: 'KA01AB1234', ownershipType: 'OWNED', preferredArea: 'Koramangala' },
      availability: { preferredWorkingHours: 'Evening', employmentType: 'PART_TIME', availableDays: ['Sat', 'Sun'] },
      consent: { termsAccepted: true, privacyAccepted: true, accuracyDeclared: true },
    });
    expect(applyExisting.status).toBe(201);
    const id = applyExisting.body.data.application._id;

    const approveExisting = await request(app)
      .patch(`/api/admin/delivery-partner/applications/${id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' });
    expect(approveExisting.status).toBe(200);
    expect(approveExisting.body.data.provisionedUser.role).toBe('DELIVERY_PARTNER');
  });

  test('Store partnership enquiry persists, can be approved, and provisions STORE_MANAGER login', async () => {
    const res = await request(app).post('/api/delivery-partner/store-enquiry').send({
      storeName: 'Fresh Corner Kirana',
      ownerName: 'Mahesh Gupta',
      email: 'mahesh@kirana.in',
      phone: '9876543219',
      city: 'Bengaluru',
      pincode: '560038',
      storeType: 'KIRANA',
    });
    expect(res.status).toBe(201);
    const list = await request(app).get('/api/admin/delivery-partner/store-enquiries').set('Authorization', `Bearer ${adminToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBe(1);

    const enquiryId = list.body.data[0]._id;
    const approve = await request(app)
      .patch(`/api/admin/delivery-partner/store-enquiries/${enquiryId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED', password: 'StoreLogin@123' });
    expect(approve.status).toBe(200);
    expect(approve.body.data.provisionedUser.role).toBe('STORE_MANAGER');
    expect(approve.body.data.provisionedStore.code).toBeTruthy();

    const storeLogin = await request(app).post('/api/v1/auth/login').send({ email: 'mahesh@kirana.in', password: 'StoreLogin@123' });
    expect(storeLogin.status).toBe(200);
    const storeProfile = await request(app).get('/api/v1/store/profile').set('Authorization', `Bearer ${storeLogin.body.data.accessToken}`);
    expect(storeProfile.status).toBe(200);
    expect(storeProfile.body.data.name).toBe('Fresh Corner Kirana');
  });
});
