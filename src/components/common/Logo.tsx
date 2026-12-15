import React from 'react';

export function Logo({
  variant = 'dark',
  size = 'md',
}: {
  variant?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg';
}) {
  const iconSize = size === 'sm' ? 'h-11 w-11' : size === 'lg' ? 'h-16 w-16' : 'h-12 w-12';
  const textSize = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';
  const textColor = variant === 'light' ? 'text-[#F7F3EA]' : 'text-[#1C1610]';

  return (
    <span className="inline-flex items-center gap-3 whitespace-nowrap shrink-0">
      <img
        src="/assets/aistudio/RestroDesk-Logo_0b5f5a7e.png"
        alt="RestroDesk logo"
        className={`${iconSize} rounded-full object-cover ring-1 ring-[#D4AF5A]/60 shrink-0`}
      />
      <span className={`font-display font-semibold tracking-tight ${textSize} ${textColor}`}>
        RestroDesk
      </span>
    </span>
  );
}
