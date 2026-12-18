const TZ = 'Africa/Kigali';
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
export function todayKigali(date = new Date()): string {
  try { return fmt.format(date); } catch { return date.toISOString().split('T')[0]; }
}
export function kigaliDateDaysAgo(days: number): string {
  return todayKigali(new Date(Date.now() - days * 86400000));
}
export function formatKigali(dateStr: string): string { return dateStr; }
export const ATTENDANCE_TIMEZONE = TZ;
