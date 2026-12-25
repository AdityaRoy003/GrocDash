import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { GrocDashLogo, Button, Card, Input, StatusBanner } from '@grocdash/ui';
import { api } from '../lib/api';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [token, setToken] = useState(params.get('token') || '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    if (password.length < 8) return setErr('Password must be at least 8 characters.');
    if (password !== confirm) return setErr('Passwords do not match.');
    setLoading(true);
    try {
      await api.post('/auth/reset-password', { token: token.trim(), password });
      setDone(true);
    } catch (e: any) {
      setErr(e.message || 'Invalid or expired reset token.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[78vh] flex items-center justify-center px-4 py-10">
      <Card className="w-full max-w-md p-7 space-y-5">
        <GrocDashLogo size="lg" subtitle="Reset Password" className="mx-auto" />
        {done ? (
          <div className="text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-[#399918] mx-auto" />
            <h1 className="text-xl font-extrabold text-[#123C2A]">Password updated!</h1>
            <p className="text-xs text-[#778078]">You can now sign in with your new password.</p>
            <Button size="lg" className="w-full" onClick={() => navigate('/auth')}>
              Go to Login
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            {err && <StatusBanner tone="red">{err}</StatusBanner>}
            <Input
              label="Reset Token"
              required
              placeholder="Paste reset token from email"
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
            <Input
              label="New Password"
              type="password"
              required
              placeholder="Min 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Input
              label="Confirm New Password"
              type="password"
              required
              placeholder="Re-enter new password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
            <Button type="submit" size="lg" className="w-full" loading={loading}>
              Update Password
            </Button>
            <div className="text-center">
              <Link to="/auth" className="text-xs font-semibold text-[#123C2A] hover:underline">
                ← Back to Login
              </Link>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
