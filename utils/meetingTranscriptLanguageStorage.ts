import AsyncStorage from '@react-native-async-storage/async-storage';

/** Desktop `localStorage` key parity for inferred transcript language by meeting id. */
const STORAGE_KEY = 'meetingTranscriptLanguageById';

export async function readMeetingTranscriptLanguageMap(): Promise<Record<string, string>> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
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

export async function getStoredTranscriptLanguageForMeeting(meetingId: string): Promise<string> {
  const m = await readMeetingTranscriptLanguageMap();
  const v = m[String(meetingId)];
  return typeof v === 'string' && v.trim() ? v.trim() : '';
}

export async function setStoredTranscriptLanguageForMeeting(meetingId: string, code: string): Promise<void> {
  const id = String(meetingId ?? '').trim();
  const c = String(code ?? '').trim();
  if (!id || !c) return;
  const m = await readMeetingTranscriptLanguageMap();
  m[id] = c;
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(m));
}
