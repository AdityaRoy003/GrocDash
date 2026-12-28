import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { ArrowLeft } from 'lucide-react';
import { GrocDashLogo, Button, Card, Input, StatusBanner } from '@grocdash/ui';
import { api, isDemoMode } from '../lib/api';
import { clearGuestCart, getGuestItems } from '../lib/guestCart';
import { pushToast, setCart, setUser } from '../store';

export function AuthPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextRaw = searchParams.get('next') || '/shop';
  const nextPath = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/shop';
  const dispatch = useDispatch();
  const [mode, setMode] = useState<'login' | 'register' | 'otp' | 'forgot'>('login');
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [otp, setOtp] = useState('');
  const [otpPreview, setOtpPreview] = useState('');
  const [resetPreviewToken, setResetPreviewToken] = useState('');

  async function finishAuth(data: any) {
    api.setTokens(data.accessToken, data.refreshToken);
    dispatch(setUser(data.user));
    const guestItems = getGuestItems();
    try {
      if (guestItems.length > 0) {
        const merged = await api.post<any>('/cart/bulk-add', {
          items: guestItems.map((i) => ({ productId: i.productId, variantSku: i.variantSku, quantity: i.quantity })),
        });
        clearGuestCart();
        dispatch(setCart(merged.data.cart));
        dispatch(pushToast({ message: `Welcome, ${data.user.name}! Merged ${merged.data.added.length} guest basket item(s).` }));
      } else {
        const cartRes = await api.get<any>('/cart');
        dispatch(setCart(cartRes.data));
        dispatch(pushToast({ message: `Welcome, ${data.user.name}!` }));
      }
    } catch {
      dispatch(pushToast({ message: `Welcome, ${data.user.name}!` }));
    }
    navigate(nextPath);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await api.post<any>('/auth/login', { email: form.email, password: form.password });
        await finishAuth(res.data);
      } else if (mode === 'register') {
        const res = await api.post<any>('/auth/register', {
          name: form.name,
          email: form.email,
          phone: form.phone || undefined,
          password: form.password,
        });
        await finishAuth(res.data);
      } else if (mode === 'forgot') {
        const res = await api.post<any>('/auth/forgot-password', { email: form.email });
        if (res.data?.devResetToken) setResetPreviewToken(res.data.devResetToken);
        dispatch(pushToast({ message: res.message || 'Reset link generated', tone: 'info' }));
      }
    } catch (err: any) {
      dispatch(pushToast({ message: err.message || 'Authentication failed', tone: 'error' }));
    } finally {
      setLoading(false);
    }
  }

  async function handleOtpRequest() {
    setLoading(true);
    try {
      const res = await api.post<any>('/auth/otp/request', { phone: form.phone });
      if (res.data.devOtpPreview) setOtpPreview(res.data.devOtpPreview);
      dispatch(pushToast({ message: res.message || 'OTP sent', tone: 'info' }));
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    } finally {
      setLoading(false);
    }
  }

  async function handleOtpVerify() {
    setLoading(true);
    try {
      const res = await api.post<any>('/auth/otp/verify', { phone: form.phone, otp });
      await finishAuth(res.data);
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    } finally {
      setLoading(false);
    }
  }

  async function quickDemoLogin(email: string) {
    setLoading(true);
    try {
      const res = await api.post<any>('/auth/login', { email, password: 'Password@123' });
      await finishAuth(res.data);
    } catch (err: any) {
      dispatch(pushToast({ message: err.message, tone: 'error' }));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8 bg-[#F4F6F1] relative">
      <button
        type="button"
        onClick={() => {
          const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
          if (idx > 0) navigate(-1);
          else navigate('/shop');
        }}
        aria-label="Go back"
        className="absolute top-4 left-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#123C2A]/12 text-xs font-bold text-[#123C2A] shadow-sm cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back
      </button>
      <div className="w-full max-w-md space-y-4">
        <div className="text-center mb-2">
          <GrocDashLogo size="lg" subtitle="Everyday Essentials. Delivered Smarter." className="mx-auto" />
        </div>

        <Card className="p-6 space-y-4">
          <div className="grid grid-cols-3 bg-[#F4F6F1] rounded-xl p-1 text-xs font-bold">
            {(['login', 'register', 'otp'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`py-2 rounded-lg capitalize cursor-pointer ${mode === m ? 'bg-[#123C2A] text-[#A8E64C]' : 'text-[#556058]'}`}
              >
                {m === 'otp' ? 'Phone OTP' : m}
              </button>
            ))}
          </div>

          {mode === 'otp' ? (
            <div className="space-y-3">
              <Input label="Indian Mobile Number" placeholder="+919800000010" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <Button type="button" variant="outline" className="w-full" onClick={handleOtpRequest} loading={loading}>
                Send 6-Digit OTP
              </Button>
              {otpPreview && <StatusBanner tone="amber">Dev OTP Preview: <strong>{otpPreview}</strong></StatusBanner>}
              <Input label="Enter OTP" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />
              <Button type="button" className="w-full" onClick={handleOtpVerify} loading={loading}>
                Verify & Log In
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === 'register' && (
                <Input label="Full Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              )}
              <Input label="Email Address" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              {mode === 'register' && (
                <Input label="Mobile (Optional)" placeholder="+919876543210" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              )}
              {mode !== 'forgot' && (
                <Input label="Password" type="password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              )}
              <Button type="submit" size="lg" className="w-full" loading={loading}>
                {mode === 'login' ? 'Log In' : mode === 'register' ? 'Create Account' : 'Send Reset Link'}
              </Button>
              {mode === 'forgot' && (
                <div className="space-y-2">
                  {resetPreviewToken && (
                    <StatusBanner tone="amber">
                      <span className="truncate">Dev Reset Token ready.</span>
                      <Link to={`/reset-password?token=${encodeURIComponent(resetPreviewToken)}`} className="font-bold underline shrink-0">
                        Open Reset Form →
                      </Link>
                    </StatusBanner>
                  )}
                  <Link to="/reset-password" className="block text-xs font-semibold text-[#123C2A] hover:underline text-center">
                    Already have a reset token? Reset password →
                  </Link>
                </div>
              )}
              {mode === 'login' && (
                <button type="button" onClick={() => setMode('forgot')} className="text-xs font-semibold text-[#123C2A] hover:underline w-full text-center cursor-pointer">
                  Forgot password?
                </button>
              )}
            </form>
          )}
        </Card>

        {isDemoMode && (
          <Card className="p-4 space-y-2.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#778078]">
              Development Demo Accounts (Password@123)
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button size="xs" variant="secondary" onClick={() => quickDemoLogin('customer@grocdash.in')}>
                Customer (Ananya)
              </Button>
              <Button size="xs" variant="outline" onClick={() => quickDemoLogin('customer2@grocdash.in')}>
                Customer 2 (Siddharth)
              </Button>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
