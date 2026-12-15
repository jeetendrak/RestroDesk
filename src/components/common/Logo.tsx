import React from 'react';

export function Logo({
  variant = 'dark',
  size = 'md',
}: {
  variant?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg';
}) {
  const iconSize = size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-10 w-10' : 'h-8 w-8';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';
  const textColor = variant === 'light' ? 'text-[#F7F3EA]' : 'text-[#1C1610]';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        viewBox="0 0 36 36"
        fill="none"
        className={iconSize}
        aria-hidden="true"
      >
        <rect
          x="2"
          y="2"
          width="32"
          height="32"
          rx="9"
          fill={variant === 'light' ? '#1B1611' : '#131D18'}
          stroke="#D4AF5A"
          strokeWidth="1.5"
        />
        <rect x="9" y="9" width="7" height="7" rx="1.5" stroke="#D4AF5A" strokeWidth="1.6" />
        <rect x="20" y="9" width="7" height="7" rx="1.5" stroke="#D4AF5A" strokeWidth="1.6" />
        <rect x="9" y="20" width="7" height="7" rx="1.5" stroke="#D4AF5A" strokeWidth="1.6" />
        <path
          d="M20.5 23.5H27M23.75 20.25V26.75"
          stroke="#D4AF5A"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
      <span className={`font-display font-semibold tracking-tight ${textSize} ${textColor}`}>
        RestoFlow
      </span>
    </span>
  );
}
