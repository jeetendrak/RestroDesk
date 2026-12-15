import { useEffect, useState } from 'react';

type LogoSize = 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<LogoSize, string> = {
  sm: 'h-11 w-11 text-xs rounded-xl',
  md: 'h-12 w-12 sm:h-14 sm:w-14 text-base rounded-xl',
  lg: 'h-16 w-16 text-lg rounded-2xl',
  xl: 'h-20 w-20 text-xl rounded-2xl',
};

export function RestaurantLogo({
  logoUrl,
  name,
  size = 'md',
  theme = 'light',
  className = '',
}: {
  logoUrl?: string | null;
  name?: string | null;
  size?: LogoSize;
  theme?: 'light' | 'dark';
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const cleanUrl = logoUrl?.trim() || '';

  useEffect(() => {
    setFailed(false);
  }, [cleanUrl]);

  const initials = (name?.trim() || 'RD').slice(0, 2).toUpperCase();
  const sizeClass = SIZE_CLASSES[size];

  if (!cleanUrl || failed) {
    return (
      <div
        aria-label={name || 'Restaurant logo'}
        className={`flex aspect-square shrink-0 items-center justify-center bg-[#131D18] font-display font-semibold text-[#D4AF5A] border border-[#D4AF5A]/40 ${sizeClass} ${className}`}
      >
        {initials}
      </div>
    );
  }

  return (
    <div
      className={`aspect-square shrink-0 overflow-hidden border flex items-center justify-center ${
        theme === 'dark'
          ? 'border-white/15 bg-[#1B1611]'
          : 'border-[#D4AF5A]/45 bg-white shadow-2xs'
      } ${sizeClass} ${className}`}
    >
      <img
        src={cleanUrl}
        alt={name ? `${name} logo` : 'Restaurant logo'}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-contain"
      />
    </div>
  );
}
