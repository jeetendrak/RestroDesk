import React, { useState } from 'react';
import { UtensilsCrossed, X } from 'lucide-react';
import type { OrderStatus, PaymentStatus, ServiceRequestStatus } from '../../types';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'gold' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF5A] disabled:opacity-50 disabled:pointer-events-none cursor-pointer';

  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary: 'bg-[#131D18] text-white hover:bg-[#1e2d25] shadow-xs',
    gold: 'bg-[#A87C28] text-white hover:bg-[#8E671F] shadow-xs',
    secondary: 'bg-stone-100 text-stone-900 hover:bg-stone-200',
    outline: 'border border-stone-300 bg-white text-stone-800 hover:bg-stone-50',
    danger: 'bg-red-600 text-white hover:bg-red-700',
    ghost: 'text-stone-700 hover:bg-stone-100',
  };

  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'h-9 px-3.5 text-xs',
    md: 'h-10 px-4 text-sm',
    lg: 'h-12 px-6 text-sm',
  };

  return (
    <button
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Card({
  className = '',
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`rounded-2xl border border-[#E6E4DE] bg-white ${className}`}>
      {children}
    </div>
  );
}

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, className = '', id, ...props }, ref) => {
    const inputId = id || label?.toLowerCase().replace(/\s+/g, '-');
    return (
      <div className="space-y-1.5">
        {label && (
          <label htmlFor={inputId} className="block text-xs font-medium text-stone-700">
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={`w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#A87C28] focus:outline-none focus:ring-2 focus:ring-[#D4AF5A]/25 ${className}`}
          {...props}
        />
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    );
  },
);
Input.displayName = 'Input';

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, className = '', id, children, ...props }, ref) => {
    const selectId = id || label?.toLowerCase().replace(/\s+/g, '-');
    return (
      <div className="space-y-1.5">
        {label && (
          <label htmlFor={selectId} className="block text-xs font-medium text-stone-700">
            {label}
          </label>
        )}
        <select
          ref={ref}
          id={selectId}
          className={`w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 focus:border-[#A87C28] focus:outline-none focus:ring-2 focus:ring-[#D4AF5A]/25 ${className}`}
          {...props}
        >
          {children}
        </select>
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    );
  },
);
Select.displayName = 'Select';

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`relative max-h-[90vh] w-full ${maxWidth} overflow-y-auto rounded-2xl border border-stone-200 bg-white p-6 shadow-xl`}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-stone-100">
          <div>
            <h3 className="font-display text-lg font-semibold text-stone-900">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-stone-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="pt-4">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  confirmVariant = 'danger',
  loading = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  confirmVariant?: 'danger' | 'primary' | 'gold';
  loading?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md">
      <p className="text-sm text-stone-600 leading-relaxed">{message}</p>
      <div className="mt-6 flex items-center justify-end gap-2.5">
        <Button variant="outline" onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        <Button variant={confirmVariant} onClick={onConfirm} disabled={loading}>
          {loading ? 'Processing...' : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

export function StatusText({
  status,
}: {
  status: OrderStatus | PaymentStatus | ServiceRequestStatus | string;
}) {
  const map: Record<string, { label: string; color: string }> = {
    new: { label: 'New', color: 'text-amber-700' },
    accepted: { label: 'Accepted', color: 'text-sky-700' },
    preparing: { label: 'Preparing', color: 'text-orange-700' },
    ready: { label: 'Ready', color: 'text-emerald-700' },
    served: { label: 'Served', color: 'text-teal-700' },
    completed: { label: 'Completed', color: 'text-emerald-800' },
    cancelled: { label: 'Cancelled', color: 'text-red-700' },
    pending: { label: 'Pending', color: 'text-amber-700' },
    unverified: { label: 'Unverified UTR', color: 'text-amber-700' },
    paid: { label: 'Paid', color: 'text-emerald-700' },
    partially_paid: { label: 'Partially Paid', color: 'text-sky-700' },
    refunded: { label: 'Refunded', color: 'text-stone-600' },
    in_progress: { label: 'In Progress', color: 'text-sky-700' },
    available: { label: 'Available', color: 'text-emerald-700' },
    occupied: { label: 'Occupied', color: 'text-amber-700' },
    reserved: { label: 'Reserved', color: 'text-sky-700' },
    cleaning: { label: 'Cleaning', color: 'text-stone-600' },
    open: { label: 'Open', color: 'text-emerald-700' },
    closed: { label: 'Closed', color: 'text-stone-500' },
    not_requested: { label: 'Not Requested', color: 'text-stone-500' },
    bill_requested: { label: 'Bill Requested', color: 'text-amber-700' },
  };
  const info = map[status] ?? { label: status, color: 'text-stone-700' };
  return <span className={`text-xs font-semibold ${info.color}`}>{info.label}</span>;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-stone-100 text-stone-600">
        {icon}
      </div>
      <h3 className="mt-4 font-display text-base font-semibold text-stone-900">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-stone-500 leading-relaxed">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function SkeletonRows({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="h-14 w-full animate-pulse rounded-xl border border-stone-100 bg-stone-100/80"
        />
      ))}
    </div>
  );
}

export function DishImage({
  src,
  alt,
  className = '',
}: {
  src?: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F3ECE0] to-[#E8DEC9] text-[#8E671F] ${className}`}
      >
        <UtensilsCrossed className="h-6 w-6 opacity-70" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
