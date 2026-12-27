import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Upload, CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';
import { Badge, Button, Card, Input, StatusBanner } from '@grocdash/ui';
import { api, APP_URLS } from '../lib/api';
import { PublicNav } from '../components/landing/PublicNav';

export function ApplicationStatusPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [applicantId, setApplicantId] = useState(params.get('id') || '');
  const [token, setToken] = useState(params.get('token') || '');
  const [application, setApplication] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [settingPw, setSettingPw] = useState(false);
  const [justSetCreds, setJustSetCreds] = useState<{ email: string; password: string } | null>(null);
  const deliveryAppUrl = APP_URLS.delivery;

  async function lookup(idVal = applicantId, tokVal = token) {
    if (!idVal.trim() || !tokVal.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.get<any>(
        `/delivery-partner/application-status?applicantId=${encodeURIComponent(idVal.trim())}&token=${encodeURIComponent(tokVal.trim())}`
      );
      setApplication(res.data);
    } catch (err: any) {
      setApplication(null);
      setError(err.message || 'Unable to verify application credentials.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (params.get('id') && params.get('token')) {
      lookup(params.get('id')!, params.get('token')!);
    }
  }, []);

  async function uploadRequestedDoc(docType: string, file?: File) {
    if (!file || !application) return;
    setNotice('');
    setError('');
    try {
      const fd = new FormData();
      fd.append('applicantId', applicantId.trim());
      fd.append('trackingToken', token.trim());
      fd.append('docType', docType);
      fd.append('file', file);
      await api.post('/delivery-partner/upload-document', fd);
      setNotice(`Uploaded ${docType.replace(/_/g, ' ')} successfully.`);
      await lookup();
    } catch (err: any) {
      setError(err.message || 'Upload failed.');
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F6F1] text-[#151B18] pb-16">
      <PublicNav forceSolid />
      <div className="max-w-3xl mx-auto px-5 pt-24 space-y-6">
        <button
          type="button"
          onClick={() => navigate('/delivery-partner')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#123C2A]/12 hover:bg-[#123C2A] hover:text-[#A8E64C] text-xs font-bold text-[#123C2A] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </button>
        <div className="space-y-1">
          <h1 className="text-3xl font-extrabold text-[#123C2A]">Application Status Tracker</h1>
          <p className="text-sm text-[#5d6860]">
            Protected by your private tracking token. Application details are never exposed via public ID alone.
          </p>
        </div>

        <Card className="p-6 space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              lookup();
            }}
            className="grid sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-4">
              <Input label="Application ID" placeholder="GDP-2612-XXXX" required value={applicantId} onChange={(e) => setApplicantId(e.target.value.toUpperCase())} />
            </div>
            <div className="sm:col-span-6">
              <Input label="Private Tracking Token" placeholder="Paste token from confirmation" required value={token} onChange={(e) => setToken(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" className="w-full" loading={loading}>Check</Button>
            </div>
          </form>
        </Card>

        {error && <StatusBanner tone="red">{error}</StatusBanner>}
        {notice && <StatusBanner tone="green">{notice}</StatusBanner>}

        {application && (
          <Card className="p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs text-[#778078] font-mono">{application.applicantId}</div>
                <h2 className="text-2xl font-extrabold text-[#123C2A]">{application.fullName}</h2>
                <div className="text-xs text-[#5d6860]">
                  {application.city}, {application.state} • {application.vehicleDetails?.vehicleType}
                </div>
              </div>
              <Badge
                tone={
                  ['APPROVED', 'ONBOARDING', 'ACTIVE'].includes(application.applicationStatus)
                    ? 'lime'
                    : application.applicationStatus === 'REJECTED'
                      ? 'red'
                      : 'amber'
                }
              >
                {application.applicationStatus.replace(/_/g, ' ')}
              </Badge>
            </div>

            {application.applicationStatus === 'ADDITIONAL_INFORMATION_REQUIRED' && (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-3">
                <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
                  <AlertTriangle className="w-4 h-4" /> Action Required: Upload Requested Documents
                </div>
                <p className="text-xs text-amber-800">{application.verificationNotes}</p>
                <div className="flex flex-wrap gap-2">
                  {(application.missingDocuments || []).map((docType: string) => (
                    <label
                      key={docType}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-amber-300 text-xs font-bold text-[#123C2A] cursor-pointer hover:bg-amber-100"
                    >
                      <Upload className="w-3.5 h-3.5" /> Re-upload {docType.replace(/_/g, ' ')}
                      <input type="file" className="hidden" accept=".jpg,.jpeg,.png,.webp,.pdf" onChange={(e) => uploadRequestedDoc(docType, e.target.files?.[0])} />
                    </label>
                  ))}
                </div>
              </div>
            )}

            {application.onboardingInstructions && (
              <div className="p-5 rounded-2xl bg-[#A8E64C]/22 border border-[#123C2A]/15 space-y-3">
                <div className="flex items-start gap-2 text-xs font-medium text-[#123C2A]">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{application.onboardingInstructions}</span>
                </div>
                {['APPROVED', 'ONBOARDING', 'ACTIVE'].includes(application.applicationStatus) && (
                  <div className="pt-2 border-t border-[#123C2A]/10 space-y-2.5">
                    <div className="text-xs font-bold text-[#123C2A]">
                      Set your Delivery Partner App password (Login email: {application.email})
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Min 8 chars (letter + number)"
                        className="flex-1 h-10 px-3 rounded-xl border border-[#123C2A]/20 bg-white text-xs"
                      />
                      <Button
                        size="sm"
                        loading={settingPw}
                        onClick={async () => {
                          setSettingPw(true);
                          setError('');
                          setNotice('');
                          try {
                            const pwValue = newPassword;
                            const res = await api.post<any>('/delivery-partner/set-password', {
                              applicantId: applicantId.trim(),
                              trackingToken: token.trim(),
                              password: pwValue,
                            });
                            setJustSetCreds({ email: res.data.email || application.email, password: pwValue });
                            setNewPassword('');
                            setNotice(res.message || 'Password set! Save your credentials below and sign in to GrocDash Rider.');
                            await lookup();
                          } catch (err: any) {
                            setError(err.message);
                          } finally {
                            setSettingPw(false);
                          }
                        }}
                      >
                        {justSetCreds ? 'Update Password' : 'Set Password'}
                      </Button>
                    </div>
                    {justSetCreds && (
                      <div className="p-3.5 rounded-xl bg-white border border-[#123C2A]/20 text-xs space-y-1">
                        <div className="font-extrabold text-[#123C2A]">Your Rider App Login Credentials (save now!)</div>
                        <div>Login Email / ID: <code className="font-bold">{justSetCreds.email}</code></div>
                        <div>Password (just set): <code className="font-bold">{justSetCreds.password}</code></div>
                        <div className="text-[10px] text-[#778078]">
                          For security, passwords are hashed and never stored in plaintext — you can reset it anytime from this page or the Rider App.
                        </div>
                      </div>
                    )}
                    <a
                      href={deliveryAppUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#123C2A] text-[#A8E64C] text-xs font-extrabold hover:bg-[#195038]"
                    >
                      Open GrocDash Rider App ({deliveryAppUrl}) →
                    </a>
                  </div>
                )}
              </div>
            )}

            {application.rejectionReason && (
              <StatusBanner tone="red">Reason: {application.rejectionReason}</StatusBanner>
            )}

            <div className="space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#778078]">Uploaded Documents</h3>
              {(application.documents || []).length === 0 ? (
                <p className="text-xs text-[#778078]">No documents uploaded yet.</p>
              ) : (
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {application.documents.map((d: any) => (
                    <div key={d.docId} className="p-3 rounded-xl bg-[#F4F6F1] flex items-center justify-between text-xs">
                      <span className="font-bold truncate">{d.type.replace(/_/g, ' ')}</span>
                      <Badge tone={d.verified ? 'lime' : 'neutral'}>{d.verified ? 'Verified' : 'Uploaded'}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#778078]">Status Timeline</h3>
              {(application.statusHistory || []).map((h: any, idx: number) => (
                <div key={idx} className="flex items-start gap-3 text-xs">
                  <CheckCircle2 className="w-4 h-4 text-[#123C2A] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-[#123C2A]">{h.status.replace(/_/g, ' ')}</div>
                    {h.note && <div className="text-[#5d6860]">{h.note}</div>}
                    <div className="text-[10px] text-[#778078]">{new Date(h.timestamp).toLocaleString('en-IN')}</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        <div className="text-center text-xs text-[#778078]">
          Haven't applied yet?{' '}
          <Link to="/delivery-partner/apply" className="text-[#123C2A] font-bold hover:underline">
            Start a new application →
          </Link>
        </div>
      </div>
    </div>
  );
}
