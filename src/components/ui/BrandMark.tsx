export function BrandMark({
  className = 'h-7 w-7',
  variant = 'forest',
}: {
  className?: string;
  variant?: 'forest' | 'ivory';
}) {
  const isIvory = variant === 'ivory';
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 40 40"
      aria-hidden="true"
      className={className}
    >
      <rect
        width="40"
        height="40"
        rx="10"
        fill={isIvory ? 'rgba(245, 241, 232, 0.14)' : '#183d32'}
        stroke={isIvory ? 'rgba(216, 197, 165, 0.34)' : 'rgba(216, 197, 165, 0.3)'}
        strokeWidth="1"
      />
      <circle
        cx="20"
        cy="20"
        r="11.5"
        fill="none"
        stroke="#f5f1e8"
        strokeWidth="1.75"
      />
      <polygon points="27,13 21.8,21.8 18.2,18.2" fill="#c6a76c" />
      <polygon points="13,27 18.2,18.2 21.8,21.8" fill="#f5f1e8" />
      <circle
        cx="20"
        cy="20"
        r="1.9"
        fill="#183d32"
        stroke="#f5f1e8"
        strokeWidth="1"
      />
    </svg>
  );
}
