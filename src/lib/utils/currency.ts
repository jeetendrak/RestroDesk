export const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  AED: 'AED ',
  SGD: 'S$',
};

export function formatCurrency(amount: number, currency = 'INR'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    const symbol = CURRENCY_SYMBOLS[currency] ?? `${currency} `;
    return `${symbol}${safe.toFixed(2)}`;
  }
}

export function roundMoney(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function calculateBillBreakdown(params: {
  subtotal: number;
  gstEnabled: boolean;
  gstRate: number;
  serviceChargeEnabled: boolean;
  serviceChargeRate: number;
  discountAmount?: number;
}) {
  const subtotal = roundMoney(Math.max(0, params.subtotal));
  const discountAmount = roundMoney(Math.min(subtotal, Math.max(0, params.discountAmount ?? 0)));
  const taxableBase = roundMoney(subtotal - discountAmount);
  const gstAmount = params.gstEnabled
    ? roundMoney((taxableBase * Math.max(0, params.gstRate)) / 100)
    : 0;
  const serviceChargeAmount = params.serviceChargeEnabled
    ? roundMoney((taxableBase * Math.max(0, params.serviceChargeRate)) / 100)
    : 0;
  const totalAmount = roundMoney(taxableBase + gstAmount + serviceChargeAmount);
  return {
    subtotal,
    discountAmount,
    gstAmount,
    serviceChargeAmount,
    totalAmount,
  };
}
