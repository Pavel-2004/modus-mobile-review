export type TranslateFn = (key: string, opts?: Record<string, unknown>) => string;

/** UI label for transcript rows: user (speaker 0), optional saved name, or “Speaker n”. */
export function speakerDisplayLabel(
  t: TranslateFn,
  speaker: number,
  speakerLabel?: string | null
): string {
  const custom = speakerLabel != null && String(speakerLabel).trim() ? String(speakerLabel).trim() : '';
  if (custom) return custom;
  if (speaker === 0) return t('meeting.speakerYou');
  return t('meeting.speakerNumber', { n: speaker });
}
