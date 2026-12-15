export function formatTimestamp(
  isoString: string | undefined,
  timezone = 'Asia/Kolkata',
  options?: Intl.DateTimeFormatOptions,
): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: timezone || 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'short',
      ...options,
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

export function formatTimeOnly(isoString: string | undefined, timezone = 'Asia/Kolkata'): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: timezone || 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
}

export function getMinutesElapsed(isoString: string): number {
  const created = new Date(isoString).getTime();
  if (Number.isNaN(created)) return 0;
  return Math.max(0, Math.floor((Date.now() - created) / 60000));
}

export function isSameDayInTimezone(isoString: string, referenceDate: Date, timezone = 'Asia/Kolkata'): boolean {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return false;
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return fmt.format(d) === fmt.format(referenceDate);
  } catch {
    return d.toDateString() === referenceDate.toDateString();
  }
}

export function getDateKeyInTimezone(isoString: string, timezone = 'Asia/Kolkata'): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}
