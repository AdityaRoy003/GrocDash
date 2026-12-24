import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Copy, ShieldCheck, Upload } from 'lucide-react';
import { Badge, Button, Card, Input, StatusBanner } from '@grocdash/ui';
import { api } from '../lib/api';
import { PublicNav } from '../components/landing/PublicNav';

const STEPS = ['Personal', 'Vehicle', 'Availability', 'Bank Details', 'Review & Submit', 'Upload Docs'];

const DOC_SLOTS = [
  { type: 'PROFILE_PHOTO', label: 'Profile Photograph' },
  { type: 'IDENTITY_PROOF', label: 'Identity Proof' },
  { type: 'ADDRESS_PROOF', label: 'Address Proof' },
  { type: 'DRIVING_LICENCE', label: 'Driving Licence' },
  { type: 'VEHICLE_RC', label: 'Vehicle RC' },
  { type: 'INSURANCE', label: 'Vehicle Insurance' },
  { type: 'BANK_PROOF', label: 'Bank Verification Proof' },
];

export function DeliveryPartnerApplyPage() {
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState<{ applicantId: string; trackingToken: string } | null>(null);
  const [uploadedTypes, setUploadedTypes] = useState<string[]>([]);
  const [uploadingType, setUploadingType] = useState<string | null>(null);

  const [form, setForm] = useState({
    fullName: '',
    dateOfBirth: '1998-05-15',
    email: '',
    phone: '',
    gender: '',
    address: '',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560038',
    vehicleType: 'EV',
    registrationNumber: '',
    ownershipType: 'OWNED',
    preferredArea: 'Indiranagar',
    drivingLicenceNumber: '',
    preferredWorkingHours: 'Morning & Evening',
    employmentType: 'FLEXIBLE',
    preferredServiceArea: 'Indiranagar',
    availableDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    accountHolderName: '',
    bankName: '',
    accountNumber: '',
    ifscCode: '',
    termsAccepted: false,
    privacyAccepted: false,
    accuracyDeclared: false,
  });

  function toggleDay(day: string) {
    setForm((f) => ({
      ...f,
      availableDays: f.availableDays.includes(day) ? f.availableDays.filter((d) => d !== day) : [...f.availableDays, day],
    }));
  }

  async function handleSubmitApplication() {
    setError('');
    setSubmitting(true);
    try {
      const res = await api.post<any>('/delivery-partner/apply', {
        fullName: form.fullName,
        dateOfBirth: form.dateOfBirth,
        email: form.email,
        phone: form.phone,
        gender: form.gender || undefined,
        address: form.address,
        city: form.city,
        state: form.state,
        pincode: form.pincode,
        vehicleDetails: {
          vehicleType: form.vehicleType,
          registrationNumber: form.registrationNumber || undefined,
          ownershipType: form.ownershipType,
          preferredArea: form.preferredArea,
        },
        drivingLicenceNumber: form.drivingLicenceNumber || undefined,
        availability: {
          preferredWorkingHours: form.preferredWorkingHours,
          employmentType: form.employmentType,
          preferredServiceArea: form.preferredServiceArea,
          availableDays: form.availableDays,
        },
        bankDetails: form.accountNumber
          ? {
              accountHolderName: form.accountHolderName,
              bankName: form.bankName,
              accountNumber: form.accountNumber,
              ifscCode: form.ifscCode,
            }
          : undefined,
        consent: {
          termsAccepted: form.termsAccepted,
          privacyAccepted: form.privacyAccepted,
          accuracyDeclared: form.accuracyDeclared,
        },
      });
      setSubmitted({ applicantId: res.data.applicantId, trackingToken: res.data.trackingToken });
      setStep(5);
    } catch (err: any) {
      setError(err.message || 'Could not submit application. Please verify all fields.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFileUpload(docType: string, file?: File) {
    if (!file || !submitted) return;
    if (file.size > 5 * 1024 * 1024) {
      return setError('File exceeds 5 MB limit.');
    }
    setError('');
    setUploadingType(docType);
    try {
      const fd = new FormData();
      fd.append('applicantId', submitted.applicantId);
      fd.append('trackingToken', submitted.trackingToken);
      fd.append('docType', docType);
      fd.append('file', file);
      await api.post('/delivery-partner/upload-document', fd);
      setUploadedTypes((u) => Array.from(new Set([...u, docType])));
    } catch (err: any) {
      setError(err.message || 'Document upload failed.');
    } finally {
      setUploadingType(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F6F1] text-[#151B18] pb-16">
      <PublicNav forceSolid />
      <div className="max-w-3xl mx-auto px-5 pt-28 space-y-6">
        <div className="space-y-1">
          <Link to="/delivery-partner" className="text-xs font-bold text-[#123C2A] inline-flex items-center gap-1 hover:underline">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Partner Overview
          </Link>
          <h1 className="text-3xl font-extrabold text-[#123C2A]">Delivery Partner Application</h1>
          <p className="text-sm text-[#5d6860]">Complete all steps honestly. Your sensitive details are encrypted and kept private.</p>
        </div>

        {/* Step Indicator */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {STEPS.map((label, i) => (
            <div
              key={label}
              className={`rounded-xl px-2 py-2 text-center text-[11px] font-bold border ${
                i === step
                  ? 'bg-[#123C2A] text-[#A8E64C] border-[#123C2A]'
                  : i < step
                    ? 'bg-[#A8E64C]/25 text-[#123C2A] border-[#123C2A]/20'
                    : 'bg-white text-[#778078] border-[#123C2A]/10'
              }`}
            >
              {i + 1}. {label}
            </div>
          ))}
        </div>

        {error && <StatusBanner tone="red">{error}</StatusBanner>}

        <Card className="p-6 sm:p-8 space-y-5">
          {step === 0 && (
            <div className="space-y-4">
              <h2 className="text-lg font-extrabold text-[#123C2A]">Step 1 — Personal Details</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <Input label="Full Name" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
                <Input label="Date of Birth" type="date" required value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} />
                <Input label="Email Address" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                <Input label="Mobile Number (+91...)" placeholder="9876543210" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <Input label="Current Residential Address" required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              <div className="grid sm:grid-cols-3 gap-4">
                <Input label="City" required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
                <Input label="State" required value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
                <Input label="Pincode" required maxLength={6} value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value.replace(/\D/g, '') })} />
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <h2 className="text-lg font-extrabold text-[#123C2A]">Step 2 — Vehicle & Licence Details</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#18251C] mb-1.5">Vehicle Type</label>
                  <select
                    value={form.vehicleType}
                    onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}
                    className="w-full h-11 px-3 rounded-xl border border-[#123C2A]/15 text-sm bg-white"
                  >
                    <option value="EV">Electric Scooter / EV</option>
                    <option value="SCOOTER">Petrol Scooter</option>
                    <option value="BIKE">Motorcycle</option>
                    <option value="CYCLE">Bicycle</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#18251C] mb-1.5">Ownership Type</label>
                  <select
                    value={form.ownershipType}
                    onChange={(e) => setForm({ ...form, ownershipType: e.target.value })}
                    className="w-full h-11 px-3 rounded-xl border border-[#123C2A]/15 text-sm bg-white"
                  >
                    <option value="OWNED">Owned</option>
                    <option value="RENTED">Rented</option>
                    <option value="LEASED">Leased</option>
                  </select>
                </div>
                <Input label="Vehicle Registration Number" placeholder="KA-03-EV-1234" value={form.registrationNumber} onChange={(e) => setForm({ ...form, registrationNumber: e.target.value.toUpperCase() })} />
                <Input label="Driving Licence Number (encrypted)" value={form.drivingLicenceNumber} onChange={(e) => setForm({ ...form, drivingLicenceNumber: e.target.value.toUpperCase() })} />
              </div>
              <Input label="Preferred Delivery Area" value={form.preferredArea} onChange={(e) => setForm({ ...form, preferredArea: e.target.value })} />
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h2 className="text-lg font-extrabold text-[#123C2A]">Step 3 — Availability</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#18251C] mb-1.5">Preference</label>
                  <select
                    value={form.employmentType}
                    onChange={(e) => setForm({ ...form, employmentType: e.target.value })}
                    className="w-full h-11 px-3 rounded-xl border border-[#123C2A]/15 text-sm bg-white"
                  >
                    <option value="FLEXIBLE">Flexible</option>
                    <option value="PART_TIME">Part-Time</option>
                    <option value="FULL_TIME">Full-Time</option>
                  </select>
                </div>
                <Input label="Preferred Working Hours" value={form.preferredWorkingHours} onChange={(e) => setForm({ ...form, preferredWorkingHours: e.target.value })} />
              </div>
              <Input label="Preferred Service Zone" value={form.preferredServiceArea} onChange={(e) => setForm({ ...form, preferredServiceArea: e.target.value })} />
              <div>
                <div className="text-xs font-semibold text-[#18251C] mb-2">Available Days</div>
                <div className="flex flex-wrap gap-2">
                  {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleDay(d)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                        form.availableDays.includes(d) ? 'bg-[#123C2A] text-[#A8E64C]' : 'bg-[#F4F6F1] text-[#5d6860]'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h2 className="text-lg font-extrabold text-[#123C2A]">Step 4 — Bank Settlement Details</h2>
              <StatusBanner tone="green">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Account numbers are AES-256 encrypted at rest and masked in dashboards. Never share UPI PINs, ATM PINs, or passwords.
              </StatusBanner>
              <div className="grid sm:grid-cols-2 gap-4">
                <Input label="Account Holder Name" value={form.accountHolderName} onChange={(e) => setForm({ ...form, accountHolderName: e.target.value })} />
                <Input label="Bank Name" value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} />
                <Input label="Account Number" value={form.accountNumber} onChange={(e) => setForm({ ...form, accountNumber: e.target.value.replace(/\D/g, '') })} />
                <Input label="IFSC Code" placeholder="HDFC0001234" value={form.ifscCode} onChange={(e) => setForm({ ...form, ifscCode: e.target.value.toUpperCase() })} />
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h2 className="text-lg font-extrabold text-[#123C2A]">Step 5 — Review & Submit Application</h2>
              <div className="p-4 rounded-2xl bg-[#F4F6F1] grid sm:grid-cols-2 gap-3 text-xs">
                <div><span className="text-[#778078]">Name</span><div className="font-bold">{form.fullName}</div></div>
                <div><span className="text-[#778078]">Email / Phone</span><div className="font-bold">{form.email} • {form.phone}</div></div>
                <div><span className="text-[#778078]">Location</span><div className="font-bold">{form.city}, {form.state} — {form.pincode}</div></div>
                <div><span className="text-[#778078]">Vehicle</span><div className="font-bold">{form.vehicleType} ({form.ownershipType})</div></div>
              </div>
              <div className="space-y-2.5 text-xs">
                {[
                  ['termsAccepted', 'I accept the GrocDash Delivery Partner Terms & Conditions.'],
                  ['privacyAccepted', 'I consent to secure collection and verification of my application details and documents.'],
                  ['accuracyDeclared', 'I declare that all submitted information is accurate and true.'],
                ].map(([key, text]) => (
                  <label key={key} className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={(form as any)[key]}
                      onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
                      className="mt-0.5 w-4 h-4 accent-[#123C2A]"
                    />
                    <span className="text-[#3f4942] font-medium">{text}</span>
                  </label>
                ))}
              </div>
              <p className="text-[11px] text-[#778078]">
                After submitting, you will immediately proceed to upload verification documents securely and receive your private Application ID & Tracking Token.
              </p>
            </div>
          )}

          {step === 5 && submitted && (
            <div className="space-y-5">
              <div className="p-5 rounded-2xl bg-[#123C2A] text-white space-y-2">
                <div className="flex items-center gap-2 text-[#A8E64C] text-xs font-extrabold uppercase">
                  <CheckCircle2 className="w-4 h-4" /> Application Saved — Status: PENDING_REVIEW
                </div>
                <div className="grid sm:grid-cols-2 gap-3 pt-1 text-xs">
                  <div>
                    <div className="text-white/60">Application ID</div>
                    <div className="font-mono font-extrabold text-base">{submitted.applicantId}</div>
                  </div>
                  <div>
                    <div className="text-white/60">Private Tracking Token (save now!)</div>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(submitted.trackingToken)}
                      className="font-mono font-bold text-[#A8E64C] inline-flex items-center gap-1 break-all text-left cursor-pointer"
                    >
                      {submitted.trackingToken} <Copy className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="font-extrabold text-[#123C2A] mb-1">Step 6 — Secure Document Uploads</h3>
                <p className="text-xs text-[#778078] mb-3">Allowed formats: JPG, PNG, WebP, or PDF (max 5 MB each). Files are stored privately.</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  {DOC_SLOTS.map((slot) => {
                    const done = uploadedTypes.includes(slot.type);
                    return (
                      <label
                        key={slot.type}
                        className={`p-3.5 rounded-2xl border-2 border-dashed flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          done ? 'border-[#123C2A] bg-[#A8E64C]/18' : 'border-[#123C2A]/20 hover:bg-[#F4F6F1]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#18251C] truncate">{slot.label}</div>
                          <div className="text-[10px] text-[#778078]">
                            {uploadingType === slot.type ? 'Uploading...' : done ? 'Uploaded securely' : 'Tap to choose file'}
                          </div>
                        </div>
                        {done ? <Badge tone="lime">Done</Badge> : <Upload className="w-4 h-4 text-[#123C2A] shrink-0" />}
                        <input
                          type="file"
                          className="hidden"
                          accept=".jpg,.jpeg,.png,.webp,.pdf"
                          onChange={(e) => handleFileUpload(slot.type, e.target.files?.[0])}
                        />
                      </label>
                    );
                  })}
                </div>
              </div>

              <Link
                to={`/delivery-partner/application-status?id=${encodeURIComponent(submitted.applicantId)}&token=${encodeURIComponent(submitted.trackingToken)}`}
              >
                <Button size="lg" className="w-full">
                  Finish & Track Application Status <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </div>
          )}

          {step < 5 && (
            <div className="flex items-center justify-between pt-4 border-t border-[#123C2A]/8">
              <Button variant="outline" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
                <ArrowLeft className="w-4 h-4" /> Back
              </Button>
              {step < 4 ? (
                <Button onClick={() => setStep((s) => s + 1)}>
                  Next Step <ArrowRight className="w-4 h-4" />
                </Button>
              ) : (
                <Button
                  size="lg"
                  loading={submitting}
                  disabled={!form.termsAccepted || !form.privacyAccepted || !form.accuracyDeclared}
                  onClick={handleSubmitApplication}
                >
                  Submit Application
                </Button>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
