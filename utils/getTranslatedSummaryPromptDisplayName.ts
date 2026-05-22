import type { TranslateFn } from '@/utils/speakerDisplayLabel';

/**
 * Igual que desktop `SUMMARY_PROMPT_ID_KEYS`: ids estables → sufijo bajo `notesView.summaryPrompts`.
 * Si el API solo devuelve ObjectIds de Mongo, este mapa no aplica y se usa `EN_NAME_TO_SUFFIX` sobre `name`.
 */
const SUMMARY_PROMPT_ID_KEYS: Record<string, string> = {
  'fb-1': 'executiveBrief',
  'fb-2': 'meetingMinutes',
  'fb-3': 'actionItems',
  'fb-4': 'detailedNotes',
};

/** Normalización alineada con desktop: trim, minúsculas, guiones largos → `-`, espacios colapsados. */
export function normalizePromptNameForLookup(raw: string): string {
  return raw
    .trim()
    .replace(/\u00a0/g, ' ')
    .toLowerCase()
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2212\ufe58\ufe63\uff0d]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/\.+$/u, '');
}

/**
 * Mapa nombre en inglés (tras `normalizePromptNameForLookup`) → sufijo i18n.
 * Extender aquí + claves en `locales/*` cuando el backend añada títulos nuevos.
 */
const EN_NAME_TO_SUFFIX: Record<string, string> = {
  // Executive brief / summary
  'executive brief': 'executiveBrief',
  'executive summary': 'executiveBrief',

  // TL;DR
  tldr: 'tldr',
  'tl;dr': 'tldr',
  'tl dr': 'tldr',

  // Meeting minutes
  'meeting minutes': 'meetingMinutes',
  minutes: 'meetingMinutes',

  // Key points / takeaways
  'key points': 'keyPoints',
  'key takeaways': 'keyPoints',
  'main points': 'keyPoints',
  highlights: 'keyPoints',

  // Action items (legacy aliases — exact "action items" title maps to enhanced-notes below)
  'action-oriented': 'actionItems',
  'action oriented': 'actionItems',
  actions: 'actionItems',

  // Detailed / full notes
  'detailed notes': 'detailedNotes',
  'full notes': 'detailedNotes',
  'comprehensive notes': 'detailedNotes',

  // Follow-up email
  'follow-up email': 'followUpEmail',
  'follow up email': 'followUpEmail',
  'follow-up': 'followUpEmail',
  'follow up': 'followUpEmail',

  // Aliases que a veces devuelve el API / variantes de producto
  'quick summary': 'tldr',
  'short summary': 'tldr',
  'long form notes': 'detailedNotes',
  'long-form notes': 'detailedNotes',
  'structured notes': 'meetingMinutes',

  // GET /api/summary-prompts (títulos en inglés del backend)
  'key decisions': 'keyDecisions',
  'discussion summary': 'discussionSummary',
  'next steps': 'nextSteps',
  'attendees & participants': 'attendeesAndParticipants',
  'questions & concerns': 'questionsAndConcerns',
  'parking lot': 'parkingLot',
  'time-stamped notes': 'timeStampedNotes',
  'quick recap': 'quickRecap',

  // Enhanced notes (`promptCategory: enhanced_notes`)
  business: 'enhancedNotesBusiness',
  personal: 'enhancedNotesPersonal',
  student: 'enhancedNotesStudent',
  'business notes': 'enhancedNotesBusiness',
  'personal notes': 'enhancedNotesPersonal',
  'student notes': 'enhancedNotesStudent',
  'action items': 'enhancedNotesActionItems',
};

function suffixForPrompt(prompt: { _id?: string; name?: string | null }): string | undefined {
  const id = prompt._id?.trim();
  if (id) {
    const byId = SUMMARY_PROMPT_ID_KEYS[id] ?? SUMMARY_PROMPT_ID_KEYS[id.toLowerCase()];
    if (byId) return byId;
  }
  const rawName = prompt.name?.trim() ?? '';
  if (!rawName) return undefined;
  const n = normalizePromptNameForLookup(rawName);
  return EN_NAME_TO_SUFFIX[n];
}

/** Misma idea que desktop: `notesView.summaryPrompts.<suffix>` o `name` del API si no hay match. */
export function getTranslatedSummaryPromptDisplayName(
  prompt: { _id?: string; name?: string | null },
  t: TranslateFn
): string {
  const rawName = prompt.name?.trim() ?? '';
  const suffix = suffixForPrompt(prompt);
  if (suffix) return t(`notesView.summaryPrompts.${suffix}`);
  return rawName;
}
