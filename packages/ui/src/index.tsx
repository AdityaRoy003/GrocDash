import React from 'react';
import { clsx } from 'clsx';

export function cn(...inputs: Array<string | false | null | undefined>) {
  return clsx(inputs);
}

export function GrocDashLogo({
  size = 'md',
  variant = 'light',
  className,
  subtitle,
}: {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'light' | 'dark';
  className?: string;
  subtitle?: string;
}) {
  const iconSize = size === 'sm' ? 30 : size === 'lg' ? 44 : 36;
  const textClass = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 drop-shadow-sm"
      >
        <rect width="48" height="48" rx="14" fill={variant === 'dark' ? '#A8E64C' : '#123C2A'} />
        <path
          d="M17 17V15.5C17 11.91 19.91 9 23.5 9H24.5C28.09 9 31 11.91 31 15.5V17"
          stroke={variant === 'dark' ? '#123C2A' : '#A8E64C'}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M12.5 18.5C12.5 17.12 13.62 16 15 16H33C34.38 16 35.5 17.12 35.5 18.5L37 33.5C37.2 35.7 35.48 37.6 33.27 37.6H14.73C12.52 37.6 10.8 35.7 11 33.5L12.5 18.5Z"
          fill={variant === 'dark' ? '#123C2A' : '#A8E64C'}
        />
        <circle cx="19.5" cy="25.5" r="2" fill={variant === 'dark' ? '#A8E64C' : '#123C2A'} />
        <circle cx="28.5" cy="25.5" r="2" fill={variant === 'dark' ? '#A8E64C' : '#123C2A'} />
        <path
          d="M19.5 30.2C21.2 32.1 26.8 32.1 28.5 30.2"
          stroke={variant === 'dark' ? '#A8E64C' : '#123C2A'}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path d="M32 10L34.5 13.5H31.5L33 17" stroke="#FFB84D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="leading-none">
        <div
          className={cn(
            'font-extrabold tracking-tight',
            textClass,
            variant === 'dark' ? 'text-white' : 'text-[#123C2A]'
          )}
        >
          Groc<span className={variant === 'dark' ? 'text-[#A8E64C]' : 'text-[#399918]'}>Dash</span>
        </div>
        {subtitle && (
          <div className={cn('text-[10px] font-semibold uppercase tracking-[0.14em] mt-0.5', variant === 'dark' ? 'text-[#A8E64C]/80' : 'text-[#778078]')}>
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'accent';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', loading, disabled, children, ...props }, ref) => {
    const variants: Record<string, string> = {
      primary: 'bg-[#123C2A] text-white hover:bg-[#195038] active:scale-[0.99] shadow-sm shadow-[#123C2A]/20',
      secondary: 'bg-[#A8E64C] text-[#123C2A] hover:bg-[#99d83d] active:scale-[0.99] font-semibold',
      outline: 'border border-[#123C2A]/20 bg-white text-[#123C2A] hover:bg-[#F4F6F1] hover:border-[#123C2A]/40',
      ghost: 'text-[#18251C] hover:bg-[#123C2A]/6',
      danger: 'bg-red-600 text-white hover:bg-red-700',
      accent: 'bg-[#FFB84D] text-[#18251C] hover:bg-[#f5ab38] font-semibold',
    };
    const sizes: Record<string, string> = {
      xs: 'h-7 px-2.5 text-xs rounded-lg gap-1',
      sm: 'h-9 px-3.5 text-sm rounded-xl gap-1.5',
      md: 'h-11 px-5 text-sm rounded-xl gap-2',
      lg: 'h-12 px-6 text-base rounded-2xl gap-2.5',
    };
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cn(
          'inline-flex items-center justify-center font-semibold transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A8E64C] focus-visible:ring-offset-2 disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      >
        {loading && (
          <span className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin" aria-hidden="true" />
        )}
        {children}
      </button>
    );
  }
);
Button.displayName = 'Button';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & { label?: string; error?: string; hint?: string }
>(({ className, label, error, hint, id, type, ...props }, ref) => {
  const autoId = React.useId();
  const inputId = id || autoId;
  const [showPw, setShowPw] = React.useState(false);
  const isPassword = type === 'password';
  const resolvedType = isPassword ? (showPw ? 'text' : 'password') : type;
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-semibold text-[#18251C] mb-1.5">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          type={resolvedType}
          className={cn(
            'w-full h-11 px-3.5 rounded-xl border bg-white text-sm text-[#18251C] placeholder:text-[#778078]/80 transition-colors focus:outline-none focus:ring-2 focus:ring-[#A8E64C] focus:border-[#123C2A]',
            isPassword && 'pr-10',
            error ? 'border-red-400 focus:ring-red-200' : 'border-[#123C2A]/15',
            className
          )}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setShowPw((v) => !v)}
            aria-label={showPw ? 'Hide password' : 'Show password'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 h-7 w-7 rounded-lg text-[#778078] hover:text-[#123C2A] hover:bg-[#F4F6F1] flex items-center justify-center cursor-pointer"
          >
            {showPw ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                <path d="m1 1 22 22" />
                <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            )}
          </button>
        )}
      </div>
      {error && <p className="mt-1 text-xs text-red-600 font-medium">{error}</p>}
      {!error && hint && <p className="mt-1 text-xs text-[#778078]">{hint}</p>}
    </div>
  );
});
Input.displayName = 'Input';

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: React.ReactNode;
  tone?: 'green' | 'lime' | 'amber' | 'red' | 'blue' | 'neutral';
  className?: string;
}) {
  const tones: Record<string, string> = {
    green: 'bg-[#123C2A]/10 text-[#123C2A]',
    lime: 'bg-[#A8E64C]/35 text-[#123C2A]',
    amber: 'bg-[#FFB84D]/25 text-[#7a4a00]',
    red: 'bg-red-100 text-red-700',
    blue: 'bg-sky-100 text-sky-800',
    neutral: 'bg-[#F4F6F1] text-[#556058]',
  };
  return (
    <span className={cn('inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap', tones[tone], className)}>
      {children}
    </span>
  );
}

export function Card({
  children,
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'bg-white rounded-2xl border border-[#123C2A]/8 shadow-[0_2px_12px_rgba(18,60,42,0.04)]',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function StatCard({
  label,
  value,
  sublabel,
  icon,
  trend,
  accent = 'green',
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: React.ReactNode;
  trend?: string;
  accent?: 'green' | 'lime' | 'amber' | 'red';
}) {
  const accents: Record<string, string> = {
    green: 'bg-[#123C2A] text-[#A8E64C]',
    lime: 'bg-[#A8E64C] text-[#123C2A]',
    amber: 'bg-[#FFB84D]/25 text-[#7a4a00]',
    red: 'bg-red-100 text-red-700',
  };
  return (
    <Card className="p-5 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#778078]">{label}</p>
        <p className="text-2xl font-extrabold text-[#18251C] mt-1 tracking-tight truncate">{value}</p>
        {(sublabel || trend) && (
          <div className="flex items-center gap-2 mt-1.5 text-xs">
            {trend && <span className="font-semibold text-[#1f6a45]">{trend}</span>}
            {sublabel && <span className="text-[#778078] truncate">{sublabel}</span>}
          </div>
        )}
      </div>
      {icon && (
        <div className={cn('h-11 w-11 rounded-2xl flex items-center justify-center shrink-0', accents[accent])}>
          {icon}
        </div>
      )}
    </Card>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-xl bg-[#123C2A]/8', className)} />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center py-12 px-6', className)}>
      {icon && (
        <div className="h-16 w-16 rounded-3xl bg-[#F4F6F1] text-[#123C2A] flex items-center justify-center mb-4">
          {icon}
        </div>
      )}
      <h3 className="text-lg font-bold text-[#18251C]">{title}</h3>
      {description && <p className="text-sm text-[#778078] max-w-md mt-1.5">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const titleId = React.useId();

  React.useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;
  const sizes: Record<string, string> = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  };
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#123C2A]/45 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={cn('w-full bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-[#123C2A]/10 max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden', sizes[size])}>
        {(title || description) && (
          <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-[#123C2A]/8 shrink-0">
            <div className="min-w-0">
              {title && <h2 id={titleId} className="text-base sm:text-lg font-bold text-[#18251C] leading-snug">{title}</h2>}
              {description && <p className="text-xs text-[#778078] mt-0.5">{description}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="h-9 w-9 rounded-full hover:bg-[#F4F6F1] text-[#778078] hover:text-[#18251C] flex items-center justify-center text-2xl leading-none shrink-0 cursor-pointer"
            >
              ×
            </button>
          </div>
        )}
        <div className="p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  loading = false,
  reasonLabel,
  reasonPlaceholder,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason?: string) => void | Promise<void>;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  loading?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
}) {
  const [reason, setReason] = React.useState('');

  React.useEffect(() => {
    if (!open) setReason('');
  }, [open]);

  return (
    <Modal open={open} onClose={onClose} title={title} description={description} size="sm">
      <div className="space-y-4">
        {reasonLabel && (
          <Input
            label={reasonLabel}
            placeholder={reasonPlaceholder || 'Enter a brief note...'}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={tone === 'danger' ? 'danger' : 'primary'}
            size="sm"
            loading={loading}
            onClick={() => onConfirm(reason.trim() || undefined)}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; fallbackTitle?: string },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60vh] flex items-center justify-center p-6">
          <Card className="max-w-md w-full p-8 text-center space-y-4">
            <GrocDashLogo size="md" className="mx-auto" />
            <h2 className="text-lg font-extrabold text-[#123C2A]">{this.props.fallbackTitle || 'Something went wrong'}</h2>
            <p className="text-xs text-[#778078] break-words">{this.state.message}</p>
            <div className="flex justify-center gap-2 pt-1">
              <Button size="sm" onClick={() => this.setState({ hasError: false, message: '' })}>
                Try Again
              </Button>
              <Button size="sm" variant="outline" onClick={() => window.location.reload()}>
                Reload Page
              </Button>
            </div>
          </Card>
        </div>
      );
    }
    return this.props.children;
  }
}

const SPLASH_KEYFRAMES = `
@keyframes gd-float-3d {
  0%, 100% { transform: translateY(0px) rotateX(-14deg) rotateY(-24deg); }
  25% { transform: translateY(-9px) rotateX(-10deg) rotateY(-10deg); }
  50% { transform: translateY(-14px) rotateX(-16deg) rotateY(14deg); }
  75% { transform: translateY(-7px) rotateX(-12deg) rotateY(2deg); }
}
@keyframes gd-shadow-pulse {
  0%, 100% { transform: scale(1) rotateX(78deg); opacity: 0.28; }
  50% { transform: scale(0.76) rotateX(78deg); opacity: 0.14; }
}
@keyframes gd-orbit-ring {
  from { transform: rotateX(72deg) rotateZ(0deg); }
  to { transform: rotateX(72deg) rotateZ(360deg); }
}
@keyframes gd-orbit-item {
  from { transform: rotateZ(0deg) translateX(64px) rotateZ(0deg) rotateX(-72deg); }
  to { transform: rotateZ(360deg) translateX(64px) rotateZ(-360deg) rotateX(-72deg); }
}
@keyframes gd-orbit-item-2 {
  from { transform: rotateZ(120deg) translateX(64px) rotateZ(-120deg) rotateX(-72deg); }
  to { transform: rotateZ(480deg) translateX(64px) rotateZ(-480deg) rotateX(-72deg); }
}
@keyframes gd-orbit-item-3 {
  from { transform: rotateZ(240deg) translateX(64px) rotateZ(-240deg) rotateX(-72deg); }
  to { transform: rotateZ(600deg) translateX(64px) rotateZ(-600deg) rotateX(-72deg); }
}
@keyframes gd-shimmer-bar {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(260%); }
}
@keyframes gd-spin-burst {
  0% { transform: translateY(-6px) rotateX(-14deg) rotateY(-24deg) scale(1); }
  50% { transform: translateY(-20px) rotateX(-8deg) rotateY(190deg) scale(1.08); }
  100% { transform: translateY(0px) rotateX(-14deg) rotateY(336deg) scale(1); }
}
@media (prefers-reduced-motion: reduce) {
  .gd-3d-bag, .gd-3d-shadow, .gd-orbit-dot, .gd-bar-runner, .gd-orbit-track {
    animation: none !important;
  }
}
`;

export const GROCDASH_TAGLINE = 'Everyday Essentials. Delivered Smarter.';

export function SplashLoader({ subtitle = GROCDASH_TAGLINE }: { subtitle?: string }) {
  const [tilt, setTilt] = React.useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [bursting, setBursting] = React.useState(false);
  const [hintIdx, setHintIdx] = React.useState(0);
  const hints = React.useMemo(
    () => [subtitle, 'Checking fresh store stock…', 'Preparing your experience…'],
    [subtitle]
  );

  React.useEffect(() => {
    const id = setInterval(() => setHintIdx((i) => (i + 1) % hints.length), 1800);
    return () => clearInterval(id);
  }, [hints.length]);

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    setTilt({ x: Math.round(-ny * 26), y: Math.round(nx * 30) });
  }

  function handleTapSpin() {
    setBursting(false);
    requestAnimationFrame(() => setBursting(true));
    setTimeout(() => setBursting(false), 750);
  }

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center justify-center bg-[#F4F6F1] p-6 select-none overflow-hidden"
      role="status"
      aria-live="polite"
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setTilt({ x: 0, y: 0 })}
    >
      <style>{SPLASH_KEYFRAMES}</style>

      {/* Interactive 3D Stage */}
      <button
        type="button"
        onClick={handleTapSpin}
        aria-label="Spin GrocDash 3D delivery bag"
        className="relative w-48 h-48 flex items-center justify-center cursor-pointer focus:outline-none mb-2"
        style={{ perspective: '900px' }}
      >
        {/* Interactive user pointer tilt wrapper */}
        <div
          className="relative w-full h-full flex items-center justify-center transition-transform duration-200 ease-out"
          style={{
            transformStyle: 'preserve-3d',
            transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
          }}
        >
          {/* Orbiting track + 3 floating grocery spheres */}
          <div
            className="gd-orbit-track absolute w-32 h-32 rounded-full border border-dashed border-[#123C2A]/20 pointer-events-none"
            style={{
              transformStyle: 'preserve-3d',
              transform: 'rotateX(72deg)',
              animation: 'gd-orbit-ring 7s linear infinite',
            }}
          />
          <div
            className="gd-orbit-dot absolute h-7 w-7 rounded-full bg-gradient-to-br from-[#ff7a59] to-[#e0482b] shadow-md flex items-center justify-center text-[11px] pointer-events-none"
            style={{ animation: 'gd-orbit-item 3.6s linear infinite' }}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-white/70 -mt-2 -ml-1.5" />
          </div>
          <div
            className="gd-orbit-dot absolute h-6 w-6 rounded-lg bg-gradient-to-br from-[#FFFFFF] to-[#dce8d9] border border-[#123C2A]/15 shadow-md flex items-center justify-center pointer-events-none"
            style={{ animation: 'gd-orbit-item-2 3.6s linear infinite' }}
          >
            <span className="h-2 w-2 rounded-sm bg-[#A8E64C]" />
          </div>
          <div
            className="gd-orbit-dot absolute h-5 w-5 rounded-full bg-gradient-to-br from-[#FFB84D] to-[#e89116] shadow-md pointer-events-none"
            style={{ animation: 'gd-orbit-item-3 3.6s linear infinite' }}
          />

          {/* 3D Extruded GrocDash Bag */}
          <div
            className="gd-3d-bag relative"
            style={{
              width: 74,
              height: 76,
              transformStyle: 'preserve-3d',
              animation: bursting
                ? 'gd-spin-burst 0.72s cubic-bezier(0.22, 1, 0.36, 1) forwards'
                : 'gd-float-3d 3.4s ease-in-out infinite',
            }}
          >
            {/* Arched Lime Handle */}
            <div
              className="absolute left-1/2 -translate-x-1/2 -top-6 w-11 h-7 rounded-t-full border-[6px] border-b-0 border-[#A8E64C]"
              style={{
                transform: 'translateX(-50%) translateZ(0px)',
                filter: 'drop-shadow(0 2px 4px rgba(9,37,26,0.2))',
              }}
            />
            {/* Front Face */}
            <div
              className="absolute inset-0 rounded-2xl bg-gradient-to-br from-[#1b573d] via-[#123C2A] to-[#09251A] border border-[#A8E64C]/35 flex flex-col items-center justify-center shadow-inner"
              style={{ transform: 'translateZ(20px)' }}
            >
              <div className="h-10 w-10 rounded-xl bg-[#A8E64C] flex flex-col items-center justify-center shadow-md">
                <div className="flex gap-2 mb-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#09251A]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-[#09251A]" />
                </div>
                <div className="h-2 w-4 rounded-b-full border-b-[2.5px] border-[#09251A]" />
              </div>
            </div>
            {/* Back Face */}
            <div
              className="absolute inset-0 rounded-2xl bg-gradient-to-br from-[#0e3122] to-[#071d14] border border-[#123C2A]/40"
              style={{ transform: 'rotateY(180deg) translateZ(20px)' }}
            />
            {/* Right Face */}
            <div
              className="absolute top-0 h-full rounded-xl bg-gradient-to-b from-[#164b34] to-[#09251A] border-y border-[#A8E64C]/20"
              style={{ width: 40, left: 17, transform: 'rotateY(90deg) translateZ(37px)' }}
            />
            {/* Left Face */}
            <div
              className="absolute top-0 h-full rounded-xl bg-gradient-to-b from-[#123C2A] to-[#071c13] border-y border-[#A8E64C]/15"
              style={{ width: 40, left: 17, transform: 'rotateY(-90deg) translateZ(37px)' }}
            />
            {/* Top Rim Face */}
            <div
              className="absolute left-0 w-full rounded-xl bg-gradient-to-br from-[#A8E64C] to-[#87cc2d]"
              style={{ height: 40, top: 18, transform: 'rotateX(90deg) translateZ(38px)' }}
            />
            {/* Bottom Face */}
            <div
              className="absolute left-0 w-full rounded-xl bg-[#071b13]"
              style={{ height: 40, top: 18, transform: 'rotateX(-90deg) translateZ(38px)' }}
            />
          </div>

          {/* Pulsing soft floor shadow */}
          <div
            className="gd-3d-shadow absolute bottom-6 w-24 h-24 rounded-full bg-[#09251A] pointer-events-none"
            style={{
              filter: 'blur(14px)',
              animation: 'gd-shadow-pulse 3.4s ease-in-out infinite',
            }}
          />
        </div>
      </button>

      {/* Brand Wordmark */}
      <div className="text-center space-y-1">
        <div className="text-2xl font-extrabold tracking-tight text-[#09251A]">
          Groc<span className="text-[#4fb816]">Dash</span>
        </div>
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#778078] min-h-[16px]">
          {hints[hintIdx]}
        </p>
      </div>

      {/* Smooth glowing progress bar */}
      <div className="mt-4 h-1.5 w-44 rounded-full bg-[#123C2A]/12 overflow-hidden relative">
        <div
          className="gd-bar-runner h-full w-2/5 rounded-full bg-gradient-to-r from-[#123C2A] via-[#A8E64C] to-[#123C2A]"
          style={{ animation: 'gd-shimmer-bar 1.35s ease-in-out infinite' }}
        />
      </div>

      <span className="mt-2.5 text-[10px] font-semibold text-[#778078]/80">
        Move cursor or tap the bag to spin
      </span>
    </div>
  );
}

/** High-visibility floating toast overlay so critical alerts are never missed while scrolled down. */
export function FloatingToast({
  message,
  tone,
  onClose,
  autoDismissMs = 4500,
}: {
  message: string;
  tone?: 'green' | 'amber' | 'red' | 'info';
  onClose: () => void;
  autoDismissMs?: number;
}) {
  React.useEffect(() => {
    if (!message || autoDismissMs <= 0) return;
    const t = setTimeout(onClose, autoDismissMs);
    return () => clearTimeout(t);
  }, [message, autoDismissMs, onClose]);

  if (!message) return null;

  const resolvedTone: 'green' | 'amber' | 'red' | 'info' =
    tone ||
    (/could not|error|fail|invalid|denied|paused|emergency|sos|cancel|reject|suspended|revoked/i.test(message)
      ? 'red'
      : /warn|expir|delay|low.?stock|exception|pending|attention/i.test(message)
        ? 'amber'
        : 'green');

  const styles = {
    green: 'bg-[#123C2A] text-white border-[#A8E64C]/50',
    amber: 'bg-[#FFB84D] text-[#18251C] border-[#7a4a00]/25',
    red: 'bg-red-600 text-white border-red-400/50',
    info: 'bg-[#09251A] text-[#A8E64C] border-[#A8E64C]/35',
  };

  return (
    <div
      role={resolvedTone === 'red' ? 'alert' : 'status'}
      aria-live={resolvedTone === 'red' ? 'assertive' : 'polite'}
      className={cn(
        'fixed top-[calc(0.85rem+env(safe-area-inset-top))] left-3 right-3 sm:left-auto sm:right-5 sm:max-w-md z-[80] rounded-2xl border shadow-2xl px-4 py-3.5 flex items-start gap-3 transition-all',
        styles[resolvedTone]
      )}
    >
      <span
        className={cn(
          'mt-0.5 h-2.5 w-2.5 rounded-full shrink-0 animate-pulse',
          resolvedTone === 'green' ? 'bg-[#A8E64C]' : resolvedTone === 'amber' ? 'bg-[#18251C]' : 'bg-white'
        )}
        aria-hidden="true"
      />
      <p className="text-xs sm:text-[13px] font-bold leading-snug flex-1">{message}</p>
      <button
        type="button"
        onClick={onClose}
        aria-label="Dismiss alert"
        className="h-6 w-6 rounded-lg hover:bg-black/15 flex items-center justify-center text-lg leading-none shrink-0 cursor-pointer"
      >
        ×
      </button>
    </div>
  );
}

export function Select({
  label,
  value,
  options,
  placeholder = 'Select...',
  onChange,
  className,
  align = 'left',
}: {
  label?: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
  onChange: (value: string) => void;
  className?: string;
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const activeLabel = options.find((o) => o.value === value)?.label || placeholder;

  return (
    <div ref={ref} className={cn('relative w-full', className)}>
      {label && <label className="block text-xs font-semibold text-[#18251C] mb-1.5">{label}</label>}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          'w-full h-11 px-3.5 rounded-xl border bg-white text-xs sm:text-sm font-medium text-[#18251C] flex items-center justify-between gap-2 transition-colors cursor-pointer',
          open ? 'ring-2 ring-[#A8E64C] border-[#123C2A]' : 'border-[#123C2A]/15 hover:border-[#123C2A]/35'
        )}
      >
        <span className="truncate">{activeLabel}</span>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={cn('text-[#556058] shrink-0 transition-transform', open && 'rotate-180')}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <ul
          role="listbox"
          className={cn(
            'absolute top-full mt-1 z-40 bg-white rounded-2xl border border-[#123C2A]/12 shadow-xl py-1.5 max-h-60 overflow-y-auto min-w-full',
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <li key={opt.value}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={cn(
                    'w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors',
                    active ? 'bg-[#123C2A] text-[#A8E64C] font-bold' : 'text-[#18251C] hover:bg-[#F4F6F1] font-medium'
                  )}
                >
                  <span className="truncate">{opt.label}</span>
                  {active && (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function OrderStatusBadge({ status }: { status: string }) {
  const toneMap: Record<string, 'green' | 'lime' | 'amber' | 'red' | 'blue' | 'neutral'> = {
    DELIVERED: 'green',
    PAYMENT_CONFIRMED: 'lime',
    ACCEPTED: 'lime',
    PICKING: 'blue',
    PACKED: 'blue',
    ASSIGNED: 'blue',
    PICKED_UP: 'blue',
    OUT_FOR_DELIVERY: 'amber',
    CREATED: 'neutral',
    PAYMENT_PENDING: 'amber',
    REFUND_PENDING: 'amber',
    CANCELLED: 'red',
    PAYMENT_FAILED: 'red',
    REFUNDED: 'neutral',
    PARTIALLY_REFUNDED: 'amber',
  };
  return <Badge tone={toneMap[status] || 'neutral'}>{status.replace(/_/g, ' ')}</Badge>;
}

export function StatusBanner({
  tone = 'amber',
  children,
  className,
}: {
  tone?: 'amber' | 'green' | 'blue' | 'red';
  children: React.ReactNode;
  className?: string;
}) {
  const tones = {
    amber: 'bg-[#FFB84D]/18 border-[#FFB84D]/40 text-[#5c3900]',
    green: 'bg-[#A8E64C]/22 border-[#123C2A]/15 text-[#123C2A]',
    blue: 'bg-sky-50 border-sky-200 text-sky-900',
    red: 'bg-red-50 border-red-200 text-red-900',
  };
  return (
    <div
      role={tone === 'red' ? 'alert' : 'status'}
      aria-live={tone === 'red' ? 'assertive' : 'polite'}
      className={cn('rounded-xl border px-4 py-2.5 text-xs font-medium flex items-center gap-2', tones[tone], className)}
    >
      {children}
    </div>
  );
}
