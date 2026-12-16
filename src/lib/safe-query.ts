/** Show a query-string message. A second decode of "100%" must not throw. */
export function safeQueryText(value: string | undefined | null): string {
  if (!value) return "";
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
