import { useState } from 'react';
import { FileText, ShieldCheck, LogOut, HelpCircle, Globe, Moon, Sun, Lock, Banknote } from 'lucide-react';
import { Badge, Button, Card, Input, StatusBanner } from '@grocdash/ui';
import { EmergencySupportButton } from './RiderPrimitives';
import type { RiderLang } from './i18n';

export function ProfileTab({
  profile,
  docInfo,
  tickets,
  lang,
  darkMode,
  soundEnabled,
  onLangChange,
  onToggleDark,
  onToggleSound,
  onChangePassword,
  onCreateTicket,
  onEmergency,
  onLogout,
}: {
  profile: any;
  docInfo: any;
  tickets: any[];
  lang: RiderLang;
  darkMode: boolean;
  soundEnabled: boolean;
  onLangChange: (l: RiderLang) => void;
  onToggleDark: () => void;
  onToggleSound: () => void;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onCreateTicket: (subject: string, category: string, message: string) => Promise<void>;
  onEmergency: (note: string) => Promise<void>;
  onLogout: () => void;
}) {
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [pwMsg, setPwMsg] = useState('');
  const [ticket, setTicket] = useState({ subject: '', category: 'DELIVERY', message: '' });

  const overall = docInfo?.overallStatus || 'PENDING';

  return (
    <div className="space-y-4">
      {/* Identity card */}
      <Card className="p-5 flex items-center gap-3.5">
        <div className="h-14 w-14 rounded-2xl bg-[#123C2A] text-[#A8E64C] font-extrabold text-xl flex items-center justify-center shrink-0">
          {(profile?.name || 'R').slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-extrabold text-base text-[#123C2A] truncate flex items-center gap-1.5">
            {profile?.name}
            {overall === 'VERIFIED' && <ShieldCheck className="w-4 h-4 text-[#399918]" />}
          </div>
          <div className="text-xs text-[#778078] truncate">{profile?.email}</div>
          <div className="mt-1 flex items-center gap-2">
            <Badge tone={overall === 'VERIFIED' || overall === 'APPROVED' ? 'lime' : 'amber'}>{overall}</Badge>
            <Badge tone="neutral">{profile?.riderProfile?.vehicleType || 'EV'}</Badge>
          </div>
        </div>
      </Card>

      {/* Document-level verification statuses */}
      <Card className="p-4 space-y-2.5">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#123C2A] flex items-center gap-1.5">
          <FileText className="w-4 h-4" /> Document Verification
        </h3>
        {(docInfo?.documents || []).length === 0 ? (
          <p className="text-xs text-[#778078]">
            Overall status: <strong>{overall}</strong>. Documents uploaded via the recruitment portal appear here with per-file verification statuses.
          </p>
        ) : (
          docInfo.documents.map((d: any) => (
            <div key={d.docId} className="p-2.5 rounded-xl bg-[#F4F6F1] flex items-center justify-between text-xs">
              <span className="font-bold truncate">{d.type.replace(/_/g, ' ')}</span>
              <Badge tone={d.status === 'VERIFIED' ? 'lime' : d.status === 'ACTION_REQUIRED' ? 'red' : 'amber'}>{d.status}</Badge>
            </div>
          ))
        )}
      </Card>

      {/* Masked bank info */}
      {docInfo?.bankMasked && (
        <Card className="p-4 text-xs space-y-1">
          <div className="font-extrabold text-[#123C2A] flex items-center gap-1.5"><Banknote className="w-4 h-4" /> Settlement Bank</div>
          <div>{docInfo.bankMasked.bankName} — <span className="font-mono">{docInfo.bankMasked.accountNumberMasked}</span></div>
          <div className="text-[#778078]">IFSC: {docInfo.bankMasked.ifscCode}</div>
        </Card>
      )}

      {/* App Preferences */}
      <Card className="p-4 space-y-3 text-xs">
        <div className="font-extrabold text-[#123C2A] uppercase tracking-wider">Preferences</div>
        <div className="flex items-center justify-between">
          <span className="font-semibold flex items-center gap-1.5"><Globe className="w-4 h-4" /> Language</span>
          <div className="flex gap-1">
            <Button size="xs" variant={lang === 'en' ? 'primary' : 'outline'} onClick={() => onLangChange('en')}>EN</Button>
            <Button size="xs" variant={lang === 'hi' ? 'primary' : 'outline'} onClick={() => onLangChange('hi')}>हिन्दी</Button>
          </div>
        </div>
        <div className="flex items-center justify-between">
          <span className="font-semibold flex items-center gap-1.5">{darkMode ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />} Dark Header Theme</span>
          <Button size="xs" variant="outline" onClick={onToggleDark}>{darkMode ? 'Dark' : 'Classic'}</Button>
        </div>
        <div className="flex items-center justify-between">
          <span className="font-semibold">Order Alert Sound & Vibration</span>
          <Button size="xs" variant={soundEnabled ? 'secondary' : 'outline'} onClick={onToggleSound}>
            {soundEnabled ? 'ON' : 'OFF'}
          </Button>
        </div>
      </Card>

      {/* Change Password */}
      <Card className="p-4 space-y-2.5">
        <div className="text-xs font-extrabold text-[#123C2A] flex items-center gap-1.5"><Lock className="w-4 h-4" /> Change Password</div>
        {pwMsg && <StatusBanner tone="green">{pwMsg}</StatusBanner>}
        <Input placeholder="Current password" type="password" value={pwForm.currentPassword} onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })} />
        <Input placeholder="New password (min 8, letter + number)" type="password" value={pwForm.newPassword} onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })} />
        <Button
          size="sm"
          variant="outline"
          className="w-full"
          onClick={async () => {
            await onChangePassword(pwForm.currentPassword, pwForm.newPassword);
            setPwForm({ currentPassword: '', newPassword: '' });
            setPwMsg('Password updated!');
          }}
        >
          Update Password
        </Button>
      </Card>

      {/* Help & Safety Center */}
      <Card className="p-4 space-y-3">
        <div className="text-xs font-extrabold text-[#123C2A] flex items-center gap-1.5"><HelpCircle className="w-4 h-4" /> Help & Support</div>
        <Input placeholder="Issue subject" value={ticket.subject} onChange={(e) => setTicket({ ...ticket, subject: e.target.value })} />
        <textarea
          rows={2}
          placeholder="Describe delivery, payment, or app issue..."
          value={ticket.message}
          onChange={(e) => setTicket({ ...ticket, message: e.target.value })}
          className="w-full p-2.5 rounded-xl border border-[#123C2A]/15 text-xs"
        />
        <Button
          size="sm"
          className="w-full"
          onClick={async () => {
            if (!ticket.subject || !ticket.message) return;
            await onCreateTicket(ticket.subject, ticket.category, ticket.message);
            setTicket({ subject: '', category: 'DELIVERY', message: '' });
          }}
        >
          Submit Support Ticket
        </Button>
        {tickets.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-[#123C2A]/8">
            {tickets.slice(0, 3).map((t) => (
              <div key={t._id} className="p-2 rounded-lg bg-[#F4F6F1] flex justify-between text-[11px]">
                <span className="truncate font-semibold">{t.ticketNumber}: {t.subject}</span>
                <Badge tone="amber">{t.status}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>

      <EmergencySupportButton onTrigger={onEmergency} />

      <Button variant="outline" className="w-full text-red-600" onClick={onLogout}>
        <LogOut className="w-4 h-4" /> Sign Out
      </Button>
    </div>
  );
}
