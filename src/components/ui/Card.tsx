import type { HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  variant?: 'default' | 'sand' | 'forest' | 'subtle';
}

export function Card({
  children,
  padding = 'md',
  variant = 'default',
  className = '',
  style,
  ...props
}: CardProps) {
  const paddings = {
    none: '',
    sm: 'p-4',
    md: 'p-5 md:p-6',
    lg: 'p-6 md:p-7',
  };

  const variants: Record<NonNullable<CardProps['variant']>, string> = {
    default:
      'bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)]',
    sand:
      'bg-[var(--sand-soft)] border border-[var(--border-strong)]/60 text-[var(--text-primary)]',
    forest:
      'surface-forest-editorial border border-[#2b5b4b] text-[#f5f1e8]',
    subtle:
      'bg-[var(--bg-subtle)]/75 border border-[var(--border-hairline)] text-[var(--text-primary)]',
  };

  return (
    <div
      className={`rounded-2xl transition-shadow duration-200 ${variants[variant]} ${paddings[padding]} ${className}`}
      style={{
        boxShadow: variant === 'subtle' ? undefined : 'var(--shadow-card)',
        ...style,
      }}
      {...props}
    >
      {children}
    </div>
  );
}
