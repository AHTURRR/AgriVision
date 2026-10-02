import React from 'react';

export type BadgeVariant = 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'primary';

interface BadgeProps {
  variant?: BadgeVariant;
  size?: 'sm' | 'md' | 'lg';
  children: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  variant = 'neutral',
  size = 'md',
  children,
  icon,
  className = '',
}) => {
  const variantStyles: Record<BadgeVariant, string> = {
    primary: 'bg-[#DCFCE7] text-[#14532D] border border-emerald-200/80',
    success: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    warning: 'bg-amber-50 text-amber-700 border border-amber-200',
    error: 'bg-rose-50 text-rose-700 border border-rose-200',
    info: 'bg-sky-50 text-sky-700 border border-sky-200',
    neutral: 'bg-slate-100 text-slate-700 border border-slate-200',
  };

  const sizeStyles: Record<'sm' | 'md' | 'lg', string> = {
    sm: 'text-[11px] px-2 py-0.5 font-medium',
    md: 'text-xs px-2.5 py-1 font-semibold',
    lg: 'text-sm px-3.5 py-1.5 font-semibold',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full transition-colors ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  );
};

export const StatusBadge: React.FC<{ status: string; className?: string }> = ({ status, className = '' }) => {
  switch (status?.toLowerCase()) {
    case 'completed':
      return (
        <Badge variant="success" size="sm" className={className}>
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
          Selesai
        </Badge>
      );
    case 'processing':
    case 'pending':
      return (
        <Badge variant="warning" size="sm" className={className}>
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping"></span>
          Diproses AI
        </Badge>
      );
    case 'failed':
      return (
        <Badge variant="error" size="sm" className={className}>
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
          Gagal
        </Badge>
      );
    case 'low_confidence':
      return (
        <Badge variant="warning" size="sm" className={className}>
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
          Perlu Cek Ulang
        </Badge>
      );
    default:
      return (
        <Badge variant="neutral" size="sm" className={className}>
          {status || 'Unknown'}
        </Badge>
      );
  }
};
