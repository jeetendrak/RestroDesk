import type { FoodType } from '../../types';

export function resolveExplicitFoodType(value?: unknown): FoodType | null {
  if (value === 'veg') return 'veg';
  if (value === 'nonVeg') return 'nonVeg';
  return null;
}

export function getFoodTypeLabel(foodType: FoodType | null, verbose = false): string {
  if (foodType === 'veg') return verbose ? 'Vegetarian' : 'Veg';
  if (foodType === 'nonVeg') return verbose ? 'Non-Vegetarian' : 'Non-Veg';
  return 'Unclassified';
}

export function FoodTypeDot({
  foodType,
  size = 'md',
}: {
  foodType: FoodType | null;
  size?: 'sm' | 'md';
}) {
  const outer = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  const inner = size === 'sm' ? 'h-1.5 w-1.5' : 'h-2 w-2';

  if (foodType === 'veg') {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-emerald-600 shadow-xs ${outer}`}
      >
        <span className={`rounded-full bg-white ${inner}`} />
      </span>
    );
  }

  if (foodType === 'nonVeg') {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-red-600 shadow-xs ${outer}`}
      >
        <span className={`rounded-full bg-white ${inner}`} />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full border border-amber-500 bg-amber-100 ${outer}`}
    >
      <span className={`rounded-full bg-amber-600 ${inner}`} />
    </span>
  );
}

export function FoodTypeBadge({
  foodType,
  showLabel = true,
  verbose = false,
  size = 'sm',
  className = '',
}: {
  foodType?: FoodType | string | null;
  showLabel?: boolean;
  verbose?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const resolved = resolveExplicitFoodType(foodType);
  const fullLabel = getFoodTypeLabel(resolved, true);
  const displayLabel = getFoodTypeLabel(resolved, verbose);

  const toneClasses =
    resolved === 'veg'
      ? 'border-emerald-200 bg-emerald-50/90 text-emerald-800'
      : resolved === 'nonVeg'
        ? 'border-red-200 bg-red-50/90 text-red-800'
        : 'border-amber-200 bg-amber-50/90 text-amber-800';

  const padClasses =
    size === 'sm'
      ? showLabel
        ? 'px-2 py-0.5 text-[11px] gap-1.5'
        : 'p-1 gap-0'
      : showLabel
        ? 'px-2.5 py-1 text-xs gap-1.5'
        : 'p-1 gap-0';

  return (
    <span
      role="status"
      aria-label={`Food type: ${fullLabel}`}
      title={fullLabel}
      className={`inline-flex shrink-0 items-center rounded-full border font-semibold leading-none ${toneClasses} ${padClasses} ${className}`}
    >
      <FoodTypeDot foodType={resolved} size={size} />
      {showLabel ? (
        <span>{displayLabel}</span>
      ) : (
        <span className="sr-only">{fullLabel}</span>
      )}
    </span>
  );
}
