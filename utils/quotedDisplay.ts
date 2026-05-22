/**
 * Wraps copy in double quotes so it reads as a literal phrase (statement / excerpt).
 * Idempotent if the string is already wrapped in straight or curly quotes.
 */
export function withLiteralQuotes(text: string | null | undefined): string {
  const t = String(text ?? '').trim();
  if (!t) {
    return '""';
  }
  const hasStraight = t.startsWith('"') && t.endsWith('"') && t.length >= 2;
  const hasCurly = t.startsWith('\u201C') && t.endsWith('\u201D') && t.length >= 2;
  if (hasStraight || hasCurly) {
    return t;
  }
  return `"${t}"`;
}
