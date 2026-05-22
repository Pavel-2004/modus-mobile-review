import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_DISPLAY_LANG_BY_ID = 'pastMeetingSummaryDisplayLangById';
const KEY_TRANSLATED_TO_BY_ID = 'meetingSummaryTranslatedToById';

async function readStringMap(key: string): Promise<Record<string, string>> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, string>;
    }
    return {};
  } catch {
    return {};
  }
}

async function writeStringMap(key: string, map: Record<string, string>): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(map));
}

/** Last chosen display language per past meeting (for list `translationPrefs`). */
export async function getPastMeetingSummaryDisplayLangForMeeting(meetingId: string): Promise<string> {
  const m = await readStringMap(KEY_DISPLAY_LANG_BY_ID);
  const v = m[String(meetingId)];
  return typeof v === 'string' && v.trim() ? v.trim() : '';
}

export async function setPastMeetingSummaryDisplayLangForMeeting(meetingId: string, languageCode: string): Promise<void> {
  const id = String(meetingId ?? '').trim();
  const lc = String(languageCode ?? '').trim();
  if (!id || !lc) return;
  const m = await readStringMap(KEY_DISPLAY_LANG_BY_ID);
  m[id] = lc;
  await writeStringMap(KEY_DISPLAY_LANG_BY_ID, m);
}

/**
 * Source of truth for Enhance / format-notes output language: same map as summary translation prefs
 * (`pastMeetingSummaryDisplayLangById`). When unset or `canonical`, omit `languageCode` on the API so the
 * server uses transcript-original language.
 */
export async function getPastMeetingSummaryStoredLangForFormatNotes(meetingId: string): Promise<string | undefined> {
  const raw = await getPastMeetingSummaryDisplayLangForMeeting(meetingId);
  const t = String(raw ?? '').trim();
  if (!t || t.toLowerCase() === 'canonical') return undefined;
  return t;
}

/** Target language we already translated this meeting to (hides translate until GET refreshes). */
export async function getMeetingSummaryTranslatedToForMeeting(meetingId: string): Promise<string> {
  const m = await readStringMap(KEY_TRANSLATED_TO_BY_ID);
  const v = m[String(meetingId)];
  return typeof v === 'string' && v.trim() ? v.trim() : '';
}

export async function setMeetingSummaryTranslatedToForMeeting(meetingId: string, languageCode: string): Promise<void> {
  const id = String(meetingId ?? '').trim();
  const lc = String(languageCode ?? '').trim();
  if (!id || !lc) return;
  const m = await readStringMap(KEY_TRANSLATED_TO_BY_ID);
  m[id] = lc;
  await writeStringMap(KEY_TRANSLATED_TO_BY_ID, m);
}

/**
 * JSON map for `GET .../past-meetings?translationPrefs=` — omits `'canonical'` (desktop parity).
 */
export async function buildPastMeetingTranslationPrefsQueryParam(): Promise<string | null> {
  const map = await readStringMap(KEY_DISPLAY_LANG_BY_ID);
  const filtered: Record<string, string> = {};
  for (const [k, v] of Object.entries(map)) {
    const id = String(k).trim();
    const vv = String(v ?? '').trim();
    if (!id || !vv || vv.toLowerCase() === 'canonical') continue;
    filtered[id] = vv;
  }
  if (Object.keys(filtered).length === 0) return null;
  return JSON.stringify(filtered);
}
