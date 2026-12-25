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

export function SplashLoader({ subtitle = 'Loading...' }: { subtitle?: string }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-[#F4F6F1] p-4" role="status" aria-live="polite">
      <GrocDashLogo size="lg" subtitle={subtitle} />
      <div className="h-1 w-32 rounded-full bg-[#123C2A]/10 overflow-hidden">
        <div className="h-full w-1/2 rounded-full bg-[#123C2A] animate-pulse" />
      </div>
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
