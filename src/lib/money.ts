/** Nearest centavo. Non-finite values become 0 so they cannot enter a balance. */
export function roundPhp(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function peso(value: number): string {
  return roundPhp(value).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Calendar day in UTC. Date-only values are stored at UTC midnight. */
export function ymd(date: Date): string {
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
