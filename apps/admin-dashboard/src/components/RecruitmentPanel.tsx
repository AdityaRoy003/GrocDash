import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FileText, AlertTriangle, XCircle, Eye, Store } from 'lucide-react';
import { Badge, Button, Card, Modal, StatCard, StatusBanner } from '@grocdash/ui';
import { api, APP_URLS } from '../lib/api';

const DOC_TYPES = [
  'PROFILE_PHOTO',
  'IDENTITY_PROOF',
  'ADDRESS_PROOF',
  'DRIVING_LICENCE',
  'VEHICLE_RC',
  'INSURANCE',
  'BANK_PROOF',
];

export function RecruitmentPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState<'applications' | 'enquiries'>('applications');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selected, setSelected] = useState<any>(null);
  const [notes, setNotes] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [missingDocs, setMissingDocs] = useState<string[]>([]);
  const [provisionResult, setProvisionResult] = useState<string>('');
  const [newRiderPassword, setNewRiderPassword] = useState('');
  const [selectedStore, setSelectedStore] = useState<any>(null);
  const [storeNotes, setStoreNotes] = useState('');
  const [storeRejectReason, setStoreRejectReason] = useState('');
  const [storePassword, setStorePassword] = useState('');
  const [storeResult, setStoreResult] = useState('');
  const [busy, setBusy] = useState(false);

  const { data } = useQuery({
    queryKey: ['admin-recruitment', statusFilter],
    queryFn: async () =>
      (await api.get<any>(`/admin/delivery-partner/applications${statusFilter !== 'ALL' ? `?status=${statusFilter}` : ''}`)).data,
  });

  const { data: enquiries } = useQuery({
    queryKey: ['admin-store-enquiries'],
    enabled: subTab === 'enquiries',
    queryFn: async () => (await api.get<any[]>('/admin/delivery-partner/store-enquiries')).data,
  });

  const k = data?.kpis || {};
  const applications = data?.applications || [];

  async function updateStatus(id: string, status: string) {
    setBusy(true);
    setProvisionResult('');
    try {
      const res = await api.patch<any>(`/admin/delivery-partner/applications/${id}/status`, {
        status,
        notes: notes || undefined,
        rejectionReason: status === 'REJECTED' ? rejectReason || 'Eligibility criteria not met' : undefined,
      });
      await qc.invalidateQueries({ queryKey: ['admin-recruitment'] });
      setSelected(res.data.application);
      if (res.data.tempOnboardingPassword) {
        setProvisionResult(
          `Provisioned DELIVERY_PARTNER user (${res.data.provisionedUser.email}). Temporary onboarding password: ${res.data.tempOnboardingPassword}`
        );
      } else if (res.data.provisionedUser) {
        setProvisionResult(`Linked existing account (${res.data.provisionedUser.email}) with DELIVERY_PARTNER role.`);
      }
      onNotice(`Application updated to ${status}`);
    } finally {
      setBusy(false);
    }
  }

  async function requestCorrection(id: string) {
    setBusy(true);
    try {
      const res = await api.post<any>(`/admin/delivery-partner/applications/${id}/request-correction`, {
        missingDocuments: missingDocs,
        notes: notes || 'Please re-upload clearer copies of the requested documents.',
      });
      await qc.invalidateQueries({ queryKey: ['admin-recruitment'] });
      setSelected(res.data);
      setMissingDocs([]);
      onNotice('Correction request sent to applicant.');
    } finally {
      setBusy(false);
    }
  }

  async function setRiderPassword(id: string) {
    if (!newRiderPassword.trim()) return;
    setBusy(true);
    setProvisionResult('');
    try {
      const res = await api.post<any>(`/admin/delivery-partner/applications/${id}/set-password`, {
        password: newRiderPassword.trim(),
      });
      setProvisionResult(res.message || `Password updated for ${res.data.email}`);
      setNewRiderPassword('');
      onNotice('Rider login password updated!');
    } catch (err: any) {
      setProvisionResult(err.message || 'Could not update password');
    } finally {
      setBusy(false);
    }
  }

  async function openPrivateDocument(appId: string, docId: string, name: string) {
    const token = api.getToken();
    const res = await fetch(`${api.baseUrl}/admin/delivery-partner/applications/${appId}/documents/${docId}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return onNotice('Unable to load document (check permissions).');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    onNotice(`Opened ${name}`);
  }

  async function updateStoreEnquiry(id: string, status: string) {
    setBusy(true);
    setStoreResult('');
    try {
      const res = await api.patch<any>(`/admin/delivery-partner/store-enquiries/${id}/status`, {
        status,
        notes: storeNotes || undefined,
        rejectionReason: status === 'REJECTED' ? storeRejectReason || 'Not eligible at this time' : undefined,
        password: status === 'APPROVED' && storePassword.trim() ? storePassword.trim() : undefined,
      });
      await qc.invalidateQueries({ queryKey: ['admin-store-enquiries'] });
      await qc.invalidateQueries({ queryKey: ['admin-stores'] });
      setSelectedStore(res.data.enquiry);
      if (res.data.tempOnboardingPassword) {
        setStoreResult(
          `Store "${res.data.provisionedStore?.name}" (${res.data.provisionedStore?.code}) APPROVED! Login email: ${res.data.provisionedUser?.email} | Password: ${res.data.tempOnboardingPassword} | Portal: ${APP_URLS.store}`
        );
        setStorePassword('');
      } else if (res.data.provisionedStore) {
        setStoreResult(
          `Store "${res.data.provisionedStore?.name}" (${res.data.provisionedStore?.code}) linked to ${res.data.provisionedUser?.email}.`
        );
      } else {
        setStoreResult(`Store enquiry updated to ${status}.`);
      }
      onNotice(`Store enquiry updated to ${status}`);
    } catch (err: any) {
      setStoreResult(err.message || 'Action failed');
    } finally {
      setBusy(false);
    }
  }

  async function setStoreManagerPassword(id: string) {
    if (!storePassword.trim()) return;
    setBusy(true);
    setStoreResult('');
    try {
      const pw = storePassword.trim();
      const res = await api.post<any>(`/admin/delivery-partner/store-enquiries/${id}/set-password`, { password: pw });
      setStoreResult(`Password set! Email: ${res.data.email} | Password: ${pw} | Login: ${APP_URLS.store}`);
      setStorePassword('');
      onNotice('Store login password updated!');
    } catch (err: any) {
      setStoreResult(err.message || 'Could not update password');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Button size="sm" variant={subTab === 'applications' ? 'primary' : 'outline'} onClick={() => setSubTab('applications')}>
            Delivery Partner Applications
          </Button>
          <Button size="sm" variant={subTab === 'enquiries' ? 'primary' : 'outline'} onClick={() => setSubTab('enquiries')}>
            <Store className="w-4 h-4" /> Store Enquiries
          </Button>
        </div>
      </div>

      {subTab === 'applications' ? (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <StatCard label="Total Apps" value={k.totalApplications ?? 0} accent="green" />
            <StatCard label="Pending" value={k.pendingApplications ?? 0} accent="amber" />
            <StatCard label="Verifying" value={k.underVerification ?? 0} accent="lime" />
            <StatCard label="Correction" value={k.needsCorrection ?? 0} accent="amber" />
            <StatCard label="Approved" value={k.approvedApplicants ?? 0} accent="green" />
            <StatCard label="Active Riders" value={k.activeDeliveryPartners ?? 0} accent="lime" />
          </div>

          <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-2 pb-0.5">
            {['ALL', 'PENDING_REVIEW', 'DOCUMENT_VERIFICATION', 'ADDITIONAL_INFORMATION_REQUIRED', 'APPROVED', 'REJECTED'].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`shrink-0 whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                  statusFilter === s ? 'bg-[#123C2A] text-[#A8E64C]' : 'bg-white border border-[#123C2A]/12 text-[#556058]'
                }`}
              >
                {s.replace(/_/g, ' ')}
              </button>
            ))}
          </div>

          <div className="md:hidden space-y-2.5">
            {applications.length === 0 ? (
              <Card className="p-6 text-center text-xs text-[#778078]">No delivery partner applications in this view yet.</Card>
            ) : (
              applications.map((a: any) => (
                <Card key={a._id} className="p-4 text-xs space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono font-bold text-[#123C2A]">{a.applicantId}</div>
                      <div className="font-bold text-[#18251C]">{a.fullName}</div>
                    </div>
                    <Badge
                      tone={
                        ['APPROVED', 'ONBOARDING', 'ACTIVE'].includes(a.applicationStatus)
                          ? 'lime'
                          : a.applicationStatus === 'REJECTED'
                            ? 'red'
                            : 'amber'
                      }
                    >
                      {a.applicationStatus.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                  <div className="text-[#778078]">{a.city} • {a.vehicleDetails?.vehicleType} • <span className="font-mono">{a.phoneMasked}</span></div>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      setSelected(a);
                      setNotes(a.verificationNotes || '');
                      setRejectReason(a.rejectionReason || '');
                      setMissingDocs(a.missingDocuments || []);
                      setProvisionResult('');
                    }}
                  >
                    <Eye className="w-3.5 h-3.5" /> Review Application
                  </Button>
                </Card>
              ))
            )}
          </div>

          <Card className="hidden md:block p-5 overflow-x-auto">
            {applications.length === 0 ? (
              <p className="text-sm text-[#778078] py-8 text-center">No delivery partner applications in this view yet.</p>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="text-[#778078] border-b">
                  <tr>
                    <th className="py-2 pr-3">App ID</th>
                    <th className="py-2 pr-3">Applicant</th>
                    <th className="py-2 pr-3">Mobile (Masked)</th>
                    <th className="py-2 pr-3">City</th>
                    <th className="py-2 pr-3">Vehicle</th>
                    <th className="py-2 pr-3">Submitted</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {applications.map((a: any) => (
                    <tr key={a._id}>
                      <td className="py-3 pr-3 font-mono font-bold text-[#123C2A]">{a.applicantId}</td>
                      <td className="py-3 pr-3 font-bold">{a.fullName}</td>
                      <td className="py-3 pr-3 font-mono">{a.phoneMasked}</td>
                      <td className="py-3 pr-3">{a.city}</td>
                      <td className="py-3 pr-3">{a.vehicleDetails?.vehicleType}</td>
                      <td className="py-3 pr-3">{new Date(a.submittedAt || a.createdAt).toLocaleDateString('en-IN')}</td>
                      <td className="py-3 pr-3">
                        <Badge
                          tone={
                            ['APPROVED', 'ONBOARDING', 'ACTIVE'].includes(a.applicationStatus)
                              ? 'lime'
                              : a.applicationStatus === 'REJECTED'
                                ? 'red'
                                : 'amber'
                          }
                        >
                          {a.applicationStatus.replace(/_/g, ' ')}
                        </Badge>
                      </td>
                      <td className="py-3">
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => {
                            setSelected(a);
                            setNotes(a.verificationNotes || '');
                            setRejectReason(a.rejectionReason || '');
                            setMissingDocs(a.missingDocuments || []);
                            setProvisionResult('');
                          }}
                        >
                          <Eye className="w-3.5 h-3.5" /> Review
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </>
      ) : (
        <>
          {/* Mobile Store Enquiries Cards */}
          <div className="md:hidden space-y-2.5">
            {!enquiries?.length ? (
              <Card className="p-6 text-center text-xs text-[#778078]">No store partnership enquiries yet.</Card>
            ) : (
              enquiries.map((e: any) => (
                <Card key={e._id} className="p-4 text-xs space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-[#18251C] truncate">{e.storeName}</div>
                      <div className="text-[#778078] truncate">{e.ownerName} • {e.city} ({e.pincode})</div>
                    </div>
                    <Badge
                      tone={
                        ['APPROVED', 'ONBOARDING'].includes(e.status)
                          ? 'lime'
                          : e.status === 'REJECTED'
                            ? 'red'
                            : e.status === 'VERIFIED'
                              ? 'green'
                              : 'amber'
                      }
                    >
                      {e.status}
                    </Badge>
                  </div>
                  <div className="text-[#556058] truncate">{e.storeType} • {e.email}</div>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      setSelectedStore(e);
                      setStoreNotes(e.notes || '');
                      setStoreRejectReason(e.rejectionReason || '');
                      setStorePassword('');
                      setStoreResult('');
                    }}
                  >
                    <Eye className="w-3.5 h-3.5" /> Review & Verify
                  </Button>
                </Card>
              ))
            )}
          </div>

          <Card className="hidden md:block p-5 overflow-x-auto">
            {!enquiries?.length ? (
              <p className="text-sm text-[#778078] py-8 text-center">No store partnership enquiries yet.</p>
            ) : (
              <table className="w-full min-w-[640px] text-xs text-left">
              <thead className="text-[#778078] border-b">
                <tr>
                  <th className="py-2 pr-3">Store Name</th>
                  <th className="py-2 pr-3">Owner</th>
                  <th className="py-2 pr-3">City</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Email</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {enquiries.map((e: any) => (
                  <tr key={e._id}>
                    <td className="py-3 pr-3 font-bold">
                      {e.storeName}
                      {e.linkedStoreId?.code && <div className="text-[10px] font-mono text-[#778078]">{e.linkedStoreId.code}</div>}
                    </td>
                    <td className="py-3 pr-3">{e.ownerName}</td>
                    <td className="py-3 pr-3">{e.city} ({e.pincode})</td>
                    <td className="py-3 pr-3">{e.storeType}</td>
                    <td className="py-3 pr-3">{e.email}</td>
                    <td className="py-3 pr-3">
                      <Badge
                        tone={
                          ['APPROVED', 'ONBOARDING'].includes(e.status)
                            ? 'lime'
                            : e.status === 'REJECTED'
                              ? 'red'
                              : e.status === 'VERIFIED'
                                ? 'green'
                                : 'amber'
                        }
                      >
                        {e.status}
                      </Badge>
                    </td>
                    <td className="py-3">
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => {
                          setSelectedStore(e);
                          setStoreNotes(e.verificationNotes || '');
                          setStoreRejectReason(e.rejectionReason || '');
                          setStorePassword('');
                          setStoreResult('');
                        }}
                      >
                        <Eye className="w-3.5 h-3.5" /> Review
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          </Card>
        </>
      )}

      {/* Detailed Review & Account Provisioning Modal */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        size="xl"
        title={`Review Application — ${selected?.applicantId || ''}`}
        description="Sensitive identity & bank numbers are encrypted at rest and masked here."
      >
        {selected && (
          <div className="space-y-5 text-xs">
            {provisionResult && <StatusBanner tone="green">{provisionResult}</StatusBanner>}

            <div className="grid sm:grid-cols-3 gap-3 bg-[#F4F6F1] p-4 rounded-2xl">
              <div><span className="text-[#778078]">Applicant</span><div className="font-bold text-sm">{selected.fullName}</div></div>
              <div><span className="text-[#778078]">Email</span><div className="font-bold">{selected.email}</div></div>
              <div><span className="text-[#778078]">Phone (Masked)</span><div className="font-mono font-bold">{selected.phoneMasked}</div></div>
              <div><span className="text-[#778078]">City / Pincode</span><div className="font-bold">{selected.city} — {selected.pincode}</div></div>
              <div><span className="text-[#778078]">Licence (Masked)</span><div className="font-mono font-bold">{selected.drivingLicenceMasked}</div></div>
              <div>
                <span className="text-[#778078]">Bank Account (Masked)</span>
                <div className="font-mono font-bold">{selected.bankDetailsMasked?.accountNumberMasked || 'Not supplied'}</div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-extrabold text-[#123C2A] uppercase tracking-wider text-[11px]">Private Documents ({selected.documents?.length || 0})</div>
              <div className="grid sm:grid-cols-2 gap-2">
                {(selected.documents || []).map((d: any) => (
                  <div key={d.docId} className="p-3 rounded-xl border border-[#123C2A]/12 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold truncate flex items-center gap-1.5"><FileText className="w-3.5 h-3.5 text-[#123C2A]" /> {d.type.replace(/_/g, ' ')}</div>
                      <div className="text-[10px] text-[#778078] truncate">{d.originalName} • {Math.round(d.sizeBytes / 1024)} KB</div>
                    </div>
                    <Button size="xs" variant="outline" onClick={() => openPrivateDocument(selected._id, d.docId, d.originalName)}>
                      View
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="font-bold text-[#123C2A]">Verification / Internal Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notes shared in audit log or applicant email when requesting corrections..."
                className="w-full p-3 rounded-xl border border-[#123C2A]/15 text-xs"
              />
            </div>

            <div className="space-y-2">
              <div className="font-bold text-[#123C2A]">Request Corrections / Missing Documents</div>
              <div className="flex flex-wrap gap-1.5">
                {DOC_TYPES.map((dt) => (
                  <button
                    key={dt}
                    type="button"
                    onClick={() =>
                      setMissingDocs((prev) => (prev.includes(dt) ? prev.filter((x) => x !== dt) : [...prev, dt]))
                    }
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                      missingDocs.includes(dt) ? 'bg-[#FFB84D] text-[#123C2A]' : 'bg-[#F4F6F1] text-[#556058]'
                    }`}
                  >
                    {dt.replace(/_/g, ' ')}
                  </button>
                ))}
              </div>
              <Button size="xs" variant="outline" loading={busy} onClick={() => requestCorrection(selected._id)}>
                <AlertTriangle className="w-3.5 h-3.5" /> Send Correction Request
              </Button>
            </div>

            <div className="pt-3 border-t border-[#123C2A]/10 space-y-2">
              {['APPROVED', 'ONBOARDING', 'ACTIVE'].includes(selected.applicationStatus) && (
                <div className="p-4 rounded-2xl bg-[#A8E64C]/20 border border-[#123C2A]/15 space-y-2.5 mb-3">
                  <div className="font-extrabold text-[#123C2A] text-xs">
                    Delivery Partner App Access ({APP_URLS.delivery})
                  </div>
                  <div className="text-[11px] text-[#18251C]">
                    Login Email: <strong>{selected.email}</strong>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={newRiderPassword}
                      onChange={(e) => setNewRiderPassword(e.target.value)}
                      placeholder="Set / reset password (min 8 chars, letter + number)"
                      className="flex-1 h-9 px-3 rounded-xl border border-[#123C2A]/20 bg-white text-xs"
                    />
                    <Button size="xs" loading={busy} onClick={() => setRiderPassword(selected._id)}>
                      Set Rider Password
                    </Button>
                  </div>
                  <a
                    href={APP_URLS.delivery}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-[11px] font-bold text-[#123C2A] underline"
                  >
                    Open Delivery Partner App →
                  </a>
                </div>
              )}

              <input
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Rejection reason (used if rejecting)"
                className="w-full h-9 px-3 rounded-xl border border-[#123C2A]/15 text-xs"
              />
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" loading={busy} onClick={() => updateStatus(selected._id, 'DOCUMENT_VERIFICATION')}>
                  Mark Verifying
                </Button>
                <Button size="sm" variant="secondary" loading={busy} onClick={() => updateStatus(selected._id, 'APPROVED')}>
                  <CheckCircle2 className="w-4 h-4" /> Approve & Provision Rider Account
                </Button>
                <Button size="sm" variant="danger" loading={busy} onClick={() => updateStatus(selected._id, 'REJECTED')}>
                  <XCircle className="w-4 h-4" /> Reject
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Store Partnership Verification, Provisioning & Credentials Modal */}
      <Modal
        open={Boolean(selectedStore)}
        onClose={() => setSelectedStore(null)}
        size="lg"
        title={`Store Enquiry — ${selectedStore?.storeName || ''}`}
        description="Verify details, approve to provision a live Store + STORE_MANAGER login, and set credentials."
      >
        {selectedStore && (
          <div className="space-y-4 text-xs">
            {storeResult && <StatusBanner tone="green">{storeResult}</StatusBanner>}

            <div className="grid sm:grid-cols-2 gap-3 bg-[#F4F6F1] p-4 rounded-2xl">
              <div><span className="text-[#778078]">Store Name</span><div className="font-bold text-sm">{selectedStore.storeName}</div></div>
              <div><span className="text-[#778078]">Owner</span><div className="font-bold">{selectedStore.ownerName}</div></div>
              <div><span className="text-[#778078]">Email (Login ID)</span><div className="font-bold">{selectedStore.email}</div></div>
              <div><span className="text-[#778078]">Phone</span><div className="font-bold">{selectedStore.phone}</div></div>
              <div><span className="text-[#778078]">City / Pincode</span><div className="font-bold">{selectedStore.city} — {selectedStore.pincode}</div></div>
              <div><span className="text-[#778078]">Type / Status</span><div className="font-bold">{selectedStore.storeType} • {selectedStore.status}</div></div>
              {selectedStore.linkedStoreId?.code && (
                <div className="sm:col-span-2"><span className="text-[#778078]">Provisioned Store Code:</span> <code className="font-bold text-[#123C2A]">{selectedStore.linkedStoreId.code}</code></div>
              )}
              {selectedStore.message && (
                <div className="sm:col-span-2 text-[#556058]"><strong>Message:</strong> {selectedStore.message}</div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-[#123C2A]">Verification Notes</label>
              <textarea
                rows={2}
                value={storeNotes}
                onChange={(e) => setStoreNotes(e.target.value)}
                placeholder="Internal review notes (e.g. verified shop licence, GST, phone call)"
                className="w-full p-3 rounded-xl border border-[#123C2A]/15 text-xs"
              />
            </div>

            {/* Store Dashboard Credentials Box */}
            <div className="p-4 rounded-2xl bg-[#A8E64C]/20 border border-[#123C2A]/15 space-y-2.5">
              <div className="font-extrabold text-[#123C2A]">
                Store Dashboard Access ({APP_URLS.store})
              </div>
              <div className="text-[11px] text-[#18251C]">
                Login Email: <strong>{selectedStore.email}</strong>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={storePassword}
                  onChange={(e) => setStorePassword(e.target.value)}
                  placeholder="Optional password on approve / set new password (min 8, letter + number)"
                  className="flex-1 h-9 px-3 rounded-xl border border-[#123C2A]/20 bg-white text-xs"
                />
                {['APPROVED', 'ONBOARDING'].includes(selectedStore.status) && (
                  <Button size="xs" loading={busy} onClick={() => setStoreManagerPassword(selectedStore._id)}>
                    Set / Reset Password
                  </Button>
                )}
              </div>
              <a
                href={APP_URLS.store}
                target="_blank"
                rel="noreferrer"
                className="inline-block text-[11px] font-bold text-[#123C2A] underline"
              >
                Open Store Dashboard ({APP_URLS.store}) →
              </a>
            </div>

            <div className="pt-2 border-t border-[#123C2A]/10 space-y-2">
              <input
                value={storeRejectReason}
                onChange={(e) => setStoreRejectReason(e.target.value)}
                placeholder="Rejection reason (used if rejecting)"
                className="w-full h-9 px-3 rounded-xl border border-[#123C2A]/15 text-xs"
              />
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" loading={busy} onClick={() => updateStoreEnquiry(selectedStore._id, 'CONTACTED')}>
                  Mark Contacted
                </Button>
                <Button size="sm" variant="outline" loading={busy} onClick={() => updateStoreEnquiry(selectedStore._id, 'VERIFIED')}>
                  Verify Store
                </Button>
                <Button size="sm" variant="secondary" loading={busy} onClick={() => updateStoreEnquiry(selectedStore._id, 'APPROVED')}>
                  <CheckCircle2 className="w-4 h-4" /> Approve & Provision Store
                </Button>
                <Button size="sm" variant="danger" loading={busy} onClick={() => updateStoreEnquiry(selectedStore._id, 'REJECTED')}>
                  <XCircle className="w-4 h-4" /> Reject
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
