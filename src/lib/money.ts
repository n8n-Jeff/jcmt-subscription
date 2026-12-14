export function peso(value: number): string {
  return value.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function ymd(date: Date): string {
  return date.toISOString().slice(0, 10);
}
