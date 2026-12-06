export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-xl bg-[var(--bg-subtle)]/90 ${className}`}
    />
  );
}

export function PageSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-8" aria-busy="true">
      <div className="flex items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-5">
        <div className="space-y-2.5">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-44" />
        </div>
        <Skeleton className="h-10 w-32" />
      </div>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
        <Skeleton className="h-52 w-full md:col-span-8" />
        <Skeleton className="h-52 w-full md:col-span-4" />
        <Skeleton className="h-44 w-full md:col-span-6" />
        <Skeleton className="h-44 w-full md:col-span-6" />
      </div>
    </div>
  );
}
