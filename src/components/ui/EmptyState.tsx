import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-start gap-3.5 rounded-xl border border-dashed border-[var(--border-strong)]/65 bg-[var(--bg-subtle)]/35 p-5 text-start">
      {icon && (
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--accent-text)]">
          {icon}
        </div>
      )}
      <div className="space-y-1">
        <p className="font-display text-base font-medium text-[var(--text-primary)]">{title}</p>
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{description}</p>
      </div>
      {action && <div className="pt-0.5">{action}</div>}
    </div>
  );
}
