import { i18n } from '@/config/i18n';

const LABEL_MAP: Record<string, string> = {
  'very high': 'personality.scoreVeryHigh',
  high: 'personality.scoreHigh',
  'above average': 'personality.scoreAboveAverage',
  average: 'personality.scoreAverage',
  moderate: 'personality.scoreModerate',
  'below average': 'personality.scoreBelowAverage',
  low: 'personality.scoreLow',
  'very low': 'personality.scoreVeryLow',
};

/** Maps common English API score labels to locale strings; unknown labels pass through. */
export function translatePersonalityScoreLabel(label: string | undefined | null): string {
  if (label == null || !String(label).trim()) return label ?? '';
  const normalized = String(label).trim().toLowerCase();
  const path = LABEL_MAP[normalized];
  if (!path) return String(label);
  const out = String(i18n.t(path));
  if (out.startsWith('[missing')) return String(label);
  return out;
}
