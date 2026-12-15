import React from 'react';

export function Logo({
  variant = 'dark',
  size = 'md',
}: {
  variant?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg';
}) {
  const iconSize = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';
  const textColor = variant === 'light' ? 'text-[#F7F3EA]' : 'text-[#1C1610]';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <img
        src="/assets/aistudio/RestroDesk-Logo_0b5f5a7e.png"
        alt="RestroDesk logo"
        className={`${iconSize} rounded-full object-cover ring-1 ring-[#D4AF5A]/50 shrink-0`}
      />
      <span className={`font-display font-semibold tracking-tight ${textSize} ${textColor}`}>
        RestroDesk
      </span>
    </span>
  );
}
