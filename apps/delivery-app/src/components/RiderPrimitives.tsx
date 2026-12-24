import React, { useState } from 'react';
import { Bell, CheckCircle2, Power, ShieldAlert, ShieldCheck, Coffee, AlertTriangle, X } from 'lucide-react';
import { Badge, Button, Card, Modal } from '@grocdash/ui';

export function RiderHeader({
  name,
  verificationStatus,
  availabilityStatus,
  unreadCount,
  darkMode,
  onToggleNotif,
  onAvailabilityChange,
}: {
  name: string;
  verificationStatus?: string;
  availabilityStatus: 'ONLINE' | 'ON_BREAK' | 'OFFLINE';
  unreadCount: number;
  darkMode: boolean;
  onToggleNotif: () => void;
  onAvailabilityChange: (next: 'ONLINE' | 'ON_BREAK' | 'OFFLINE') => void;
}) {
  return (
    <header className={`${darkMode ? 'bg-[#09251A]' : 'bg-[#123C2A]'} text-white px-4 pt-4 pb-3.5 sticky top-0 z-30 shadow-md`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-2xl bg-[#A8E64C] text-[#123C2A] font-extrabold text-sm flex items-center justify-center shrink-0">
            {(name || 'R').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-sm truncate">{name || 'Rider'}</span>
              {verificationStatus === 'VERIFIED' && <ShieldCheck className="w-4 h-4 text-[#A8E64C] shrink-0" />}
            </div>
            <div className="text-[10px] font-semibold text-white/65 uppercase tracking-wider">
              GrocDash Rider • {availabilityStatus.replace('_', ' ')}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleNotif}
            aria-label="Open notifications"
            className="relative h-9 w-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#FFB84D] text-[#123C2A] text-[10px] font-extrabold flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>

          <OnlineStatusToggle status={availabilityStatus} onChange={onAvailabilityChange} compact />
        </div>
      </div>
    </header>
  );
}

export function OnlineStatusToggle({
  status,
  onChange,
  compact = false,
}: {
  status: 'ONLINE' | 'ON_BREAK' | 'OFFLINE';
  onChange: (next: 'ONLINE' | 'ON_BREAK' | 'OFFLINE') => void;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <button
        type="button"
        onClick={() => onChange(status === 'ONLINE' ? 'OFFLINE' : 'ONLINE')}
        className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-[11px] font-extrabold cursor-pointer transition-all ${
          status === 'ONLINE'
            ? 'bg-[#A8E64C] text-[#123C2A]'
            : status === 'ON_BREAK'
              ? 'bg-[#FFB84D] text-[#123C2A]'
              : 'bg-white/15 text-white'
        }`}
      >
        <Power className="w-3.5 h-3.5" />
        {status === 'ONLINE' ? 'ON' : status === 'ON_BREAK' ? 'BRK' : 'OFF'}
      </button>
    );
  }
  return (
    <div className="grid grid-cols-3 gap-2">
      <Button size="sm" variant={status === 'ONLINE' ? 'secondary' : 'outline'} onClick={() => onChange('ONLINE')}>
        <Power className="w-3.5 h-3.5" /> Online
      </Button>
      <Button size="sm" variant={status === 'ON_BREAK' ? 'accent' : 'outline'} onClick={() => onChange('ON_BREAK')}>
        <Coffee className="w-3.5 h-3.5" /> Break
      </Button>
      <Button size="sm" variant={status === 'OFFLINE' ? 'primary' : 'outline'} onClick={() => onChange('OFFLINE')}>
        Offline
      </Button>
    </div>
  );
}

export function PerformanceCard({
  label,
  value,
  sub,
  icon,
  highlight = false,
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ReactNode;
  highlight?: boolean;
}) {
  return (
    <Card className={`p-4 flex flex-col justify-between gap-2 ${highlight ? 'bg-[#123C2A] text-white border-[#123C2A]' : ''}`}>
      <div className="flex items-center justify-between">
        <span className={`text-[11px] font-bold ${highlight ? 'text-white/70' : 'text-[#778078]'}`}>{label}</span>
        <span className={highlight ? 'text-[#A8E64C]' : 'text-[#123C2A]'}>{icon}</span>
      </div>
      <div className="text-xl font-extrabold tracking-tight">{value}</div>
      {sub && <div className={`text-[10px] font-medium ${highlight ? 'text-[#A8E64C]' : 'text-[#778078]'}`}>{sub}</div>}
    </Card>
  );
}

export function DeliveryProgress({ status }: { status: string }) {
  const stages = [
    { key: 'ACCEPTED', label: 'Accepted' },
    { key: 'ARRIVED_STORE', label: 'At Store' },
    { key: 'PICKED_UP', label: 'Picked Up' },
    { key: 'OUT_FOR_DELIVERY', label: 'Delivering' },
    { key: 'DELIVERED', label: 'Done' },
  ];
  const idx = Math.max(0, stages.findIndex((s) => s.key === status));
  return (
    <div className="flex items-center justify-between gap-1">
      {stages.map((st, i) => (
        <div key={st.key} className="flex-1 flex flex-col items-center gap-1">
          <div className={`h-1.5 w-full rounded-full ${i <= idx ? 'bg-[#123C2A]' : 'bg-[#123C2A]/12'}`} />
          <span className={`text-[9px] font-bold ${i <= idx ? 'text-[#123C2A]' : 'text-[#778078]'}`}>{st.label}</span>
        </div>
      ))}
    </div>
  );
}

export function NotificationCenter({
  open,
  notifications,
  onClose,
  onReadAll,
}: {
  open: boolean;
  notifications: any[];
  onClose: () => void;
  onReadAll: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-3">
      <Card className="w-full max-w-md max-h-[80vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b flex items-center justify-between">
          <h3 className="font-extrabold text-[#123C2A] text-sm">Notifications</h3>
          <div className="flex items-center gap-2">
            <Button size="xs" variant="ghost" onClick={onReadAll}>Mark read</Button>
            <button onClick={onClose} className="p-1 text-[#778078] cursor-pointer"><X className="w-4 h-4" /></button>
          </div>
        </div>
        <div className="p-4 space-y-2.5 overflow-y-auto">
          {notifications.length === 0 ? (
            <p className="text-xs text-[#778078] text-center py-8">You're all caught up.</p>
          ) : (
            notifications.map((n) => (
              <div
                key={n._id}
                className={`p-3 rounded-xl border text-xs ${n.isRead ? 'bg-white border-[#123C2A]/8' : 'bg-[#A8E64C]/20 border-[#123C2A]/20'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#123C2A]">{n.title}</span>
                  <Badge tone="neutral">{n.type}</Badge>
                </div>
                <p className="text-[#556058] mt-1">{n.message}</p>
                <div className="text-[10px] text-[#778078] mt-1">{new Date(n.createdAt).toLocaleString('en-IN')}</div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}

export function EmergencySupportButton({ onTrigger }: { onTrigger: (note: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
      >
        <ShieldAlert className="w-4 h-4" /> Emergency Assistance (SOS)
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Confirm Emergency Alert">
        <div className="space-y-3 text-xs">
          <div className="p-3 rounded-xl bg-red-50 text-red-900 flex gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              This alerts GrocDash Operations immediately. For life-threatening emergencies, call <strong>112</strong> directly.
            </span>
          </div>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Brief details (optional — e.g. flat tyre, minor accident, unsafe drop location)"
            className="w-full p-3 rounded-xl border border-[#123C2A]/20"
          />
          <Button
            variant="danger"
            className="w-full"
            loading={sending}
            onClick={async () => {
              setSending(true);
              try {
                await onTrigger(note);
                setOpen(false);
                setNote('');
              } finally {
                setSending(false);
              }
            }}
          >
            Send Emergency Alert
          </Button>
        </div>
      </Modal>
    </>
  );
}

export function RiderEmptyState({ icon, title, subtitle }: { icon: React.ReactNode; title: string; subtitle: string }) {
  return (
    <Card className="p-8 text-center space-y-2">
      <div className="h-12 w-12 mx-auto rounded-2xl bg-[#F4F6F1] text-[#123C2A] flex items-center justify-center">{icon}</div>
      <div className="font-bold text-sm text-[#18251C]">{title}</div>
      <p className="text-xs text-[#778078] max-w-xs mx-auto">{subtitle}</p>
    </Card>
  );
}

export function RiderSkeleton() {
  return <div className="h-24 rounded-2xl bg-[#123C2A]/8 animate-pulse" />;
}

export { CheckCircle2 };
