import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2, Bell, Lock } from 'lucide-react';
import { Badge, Button, Card, Input, Select, StatusBanner } from '@grocdash/ui';
import { api } from '../lib/api';

export function StaffPanel({ onNotice }: { onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const [newEmp, setNewEmp] = useState({ name: '', email: '', password: '', role: 'STORE_STAFF', shift: 'Morning' });
  const { data: employees } = useQuery({ queryKey: ['store-employees'], queryFn: async () => (await api.get<any[]>('/store/employees')).data });

  async function addEmployee(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.post('/store/employees', { ...newEmp, password: newEmp.password || 'Staff@123' });
      setNewEmp({ name: '', email: '', password: '', role: 'STORE_STAFF', shift: 'Morning' });
      qc.invalidateQueries({ queryKey: ['store-employees'] });
      onNotice('Staff member added successfully!');
    } catch (err: any) {
      onNotice(err.message);
    }
  }

  return (
    <div className="grid lg:grid-cols-2 gap-5">
      <Card className="p-5 space-y-3">
        <h3 className="font-extrabold text-[#123C2A]">Active Store Staff ({employees?.length || 0})</h3>
        {(employees || []).map((emp: any) => (
          <div key={emp._id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#F4F6F1] text-xs">
            <div>
              <div className="font-bold">{emp.userId?.name}</div>
              <div className="text-[#778078]">{emp.userId?.email} • Shift: {emp.shift}</div>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={emp.role === 'STORE_MANAGER' ? 'lime' : 'neutral'}>{emp.role}</Badge>
              <div className="w-32">
                <Select
                  value={emp.shift}
                  align="right"
                  onChange={async (shift) => {
                    try {
                      await api.patch(`/store/employees/${emp._id}`, { shift });
                      qc.invalidateQueries({ queryKey: ['store-employees'] });
                    } catch (err: any) {
                      onNotice(err.message || 'Could not update shift');
                    }
                  }}
                  options={[
                    { value: 'Morning', label: 'Morning' },
                    { value: 'Afternoon', label: 'Afternoon' },
                    { value: 'Evening', label: 'Evening' },
                    { value: 'Night', label: 'Night' },
                  ]}
                />
              </div>
              {emp.role !== 'STORE_MANAGER' && (
                <button
                  type="button"
                  aria-label={`Remove ${emp.userId?.name || 'employee'}`}
                  onClick={async () => {
                    try {
                      await api.delete(`/store/employees/${emp._id}`);
                      qc.invalidateQueries({ queryKey: ['store-employees'] });
                      onNotice('Employee removed from store.');
                    } catch (err: any) {
                      onNotice(err.message || 'Could not remove employee');
                    }
                  }}
                  className="text-red-600 hover:text-red-800 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ))}
      </Card>

      <Card className="p-5 space-y-3">
        <h3 className="font-extrabold text-[#123C2A]">Add Employee</h3>
        <form onSubmit={addEmployee} className="space-y-3">
          <Input label="Full Name" required value={newEmp.name} onChange={(e) => setNewEmp({ ...newEmp, name: e.target.value })} />
          <Input label="Email" type="email" required value={newEmp.email} onChange={(e) => setNewEmp({ ...newEmp, email: e.target.value })} />
          <Input label="Login Password" placeholder="Default: Staff@123" value={newEmp.password} onChange={(e) => setNewEmp({ ...newEmp, password: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Role"
              value={newEmp.role}
              onChange={(val) => setNewEmp({ ...newEmp, role: val })}
              options={[
                { value: 'STORE_STAFF', label: 'Store Staff' },
                { value: 'STORE_MANAGER', label: 'Store Manager' },
              ]}
            />
            <Select
              label="Shift"
              value={newEmp.shift}
              onChange={(val) => setNewEmp({ ...newEmp, shift: val })}
              options={[
                { value: 'Morning', label: 'Morning' },
                { value: 'Afternoon', label: 'Afternoon' },
                { value: 'Evening', label: 'Evening' },
                { value: 'Night', label: 'Night' },
              ]}
            />
          </div>
          <Button type="submit" className="w-full">Add Staff Member</Button>
        </form>
      </Card>
    </div>
  );
}

export function NotificationsPanel() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['store-notifications'], queryFn: async () => (await api.get<any>('/store/notifications')).data });

  return (
    <Card className="p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2"><Bell className="w-4 h-4" /> Store Alerts & Notifications</h3>
        <Button size="xs" variant="outline" onClick={async () => { await api.patch('/store/notifications/read-all'); qc.invalidateQueries({ queryKey: ['store-notifications'] }); }}>
          Mark All Read
        </Button>
      </div>
      {(data?.notifications || []).length === 0 ? (
        <p className="text-xs text-[#778078] py-8 text-center">No notifications yet.</p>
      ) : (
        data.notifications.map((n: any) => (
          <button
            key={n._id}
            type="button"
            onClick={async () => {
              if (n.isRead) return;
              qc.setQueryData(['store-notifications'], (prev: any) => {
                if (!prev) return prev;
                const list = (prev.notifications || []).map((item: any) =>
                  item._id === n._id ? { ...item, isRead: true } : item
                );
                return { ...prev, notifications: list, unreadCount: list.filter((item: any) => !item.isRead).length };
              });
              try {
                await api.patch(`/store/notifications/${n._id}/read`);
              } finally {
                qc.invalidateQueries({ queryKey: ['store-notifications'] });
              }
            }}
            className={`w-full text-left p-3 rounded-xl border text-xs transition-colors cursor-pointer ${
              n.isRead ? 'bg-white border-[#123C2A]/8' : 'bg-[#A8E64C]/20 border-[#123C2A]/20 hover:bg-[#A8E64C]/30'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-[#123C2A] flex items-center gap-1.5">
                {!n.isRead && <span className="h-2 w-2 rounded-full bg-[#399918] shrink-0" />}
                {n.title}
              </div>
              <div className="text-[10px] text-[#778078] shrink-0">{new Date(n.createdAt).toLocaleString('en-IN')}</div>
            </div>
            <div className="text-[#556058] mt-0.5">{n.message}</div>
          </button>
        ))
      )}
    </Card>
  );
}

export function SettingsPanel({ profile, onNotice }: { profile: any; onNotice: (msg: string) => void }) {
  const qc = useQueryClient();
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [pwStatus, setPwStatus] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);

  return (
    <div className="grid lg:grid-cols-2 gap-5">
      <Card className="p-6 space-y-4">
        <h3 className="font-extrabold text-[#123C2A]">Store Operational Configuration</h3>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            await api.patch('/store/profile', {
              name: String(fd.get('name') || profile.name),
              phone: String(fd.get('phone') || profile.phone),
              prepTimeMinutes: Number(fd.get('prepTimeMinutes')) || profile.prepTimeMinutes,
              serviceRadiusKm: Number(fd.get('serviceRadiusKm')) || profile.serviceRadiusKm,
              maxConcurrentOrders: Number(fd.get('maxConcurrentOrders')) || profile.maxConcurrentOrders,
              operatingHours: {
                open: String(fd.get('open') || '06:00'),
                close: String(fd.get('close') || '23:30'),
              },
              serviceablePincodes: String(fd.get('pincodes') || '')
                .split(',')
                .map((p) => p.trim())
                .filter(Boolean),
            });
            qc.invalidateQueries({ queryKey: ['store-profile'] });
            onNotice('Store profile saved to database!');
          }}
        >
          <div className="grid sm:grid-cols-2 gap-3">
            <Input name="name" label="Store Name" defaultValue={profile.name} required />
            <Input name="phone" label="Store Phone" defaultValue={profile.phone} required />
            <Input name="prepTimeMinutes" label="Preparation Time (mins)" type="number" defaultValue={profile.prepTimeMinutes} />
            <Input name="serviceRadiusKm" label="Delivery Radius (km)" type="number" defaultValue={profile.serviceRadiusKm} />
            <Input name="open" label="Opening Time" defaultValue={profile.operatingHours?.open || '06:00'} />
            <Input name="close" label="Closing Time" defaultValue={profile.operatingHours?.close || '23:30'} />
          </div>
          <Input name="maxConcurrentOrders" label="Max Concurrent Orders" type="number" defaultValue={profile.maxConcurrentOrders || 40} />
          <Input name="pincodes" label="Serviceable Pincodes (comma-separated)" defaultValue={profile.serviceablePincodes?.join(', ')} />
          <div className="flex items-center justify-between pt-2">
            <Badge tone={profile.verificationStatus === 'VERIFIED' ? 'lime' : 'amber'}>Status: {profile.verificationStatus}</Badge>
            <Button type="submit">Save Store Settings</Button>
          </div>
        </form>
      </Card>

      <Card className="p-6 space-y-4 h-fit">
        <h3 className="font-extrabold text-[#123C2A] flex items-center gap-2"><Lock className="w-4 h-4" /> Account Security</h3>
        {pwStatus && <StatusBanner tone={pwStatus.tone}>{pwStatus.text}</StatusBanner>}
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setPwStatus(null);
            try {
              await api.post('/store/change-password', pwForm);
              setPwForm({ currentPassword: '', newPassword: '' });
              setPwStatus({ tone: 'green', text: 'Password updated successfully!' });
            } catch (err: any) {
              setPwStatus({ tone: 'red', text: err.message });
            }
          }}
        >
          <Input label="Current Password" type="password" required value={pwForm.currentPassword} onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })} />
          <Input label="New Password (min 8, letter + number)" type="password" required value={pwForm.newPassword} onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })} />
          <Button type="submit" variant="outline" className="w-full">Change Password</Button>
        </form>
      </Card>
    </div>
  );
}
