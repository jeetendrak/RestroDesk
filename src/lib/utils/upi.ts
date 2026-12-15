export function buildUpiUri(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  transactionNote: string;
  currency?: string;
}): string {
  const pa = params.upiId.trim();
  const pn = params.payeeName.trim() || 'Restaurant';
  const am = Math.max(0.01, params.amount).toFixed(2);
  const cu = params.currency || 'INR';
  const tn = params.transactionNote.trim().slice(0, 60);

  const search = new URLSearchParams({
    pa,
    pn,
    am,
    cu,
    tn,
  });

  return `upi://pay?${search.toString()}`;
}
