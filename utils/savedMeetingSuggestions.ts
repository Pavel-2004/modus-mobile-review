import type { MeetingNotesImageTranscriptItem } from '@/api/meetingApi';

/**
 * Saved-meeting API sometimes returns placeholder rows with empty title+summary.
 * Those render as ghost cards in History / meeting-details; drop them.
 */
export function filterNonEmptySavedSuggestionRows<T extends { title?: string; summary?: string }>(
  rows: T[] | undefined | null
): T[] {
  if (!rows?.length) return [];
  return rows.filter((s) => {
    const t = String(s?.title ?? '').trim();
    const u = String(s?.summary ?? '').trim();
    return t.length > 0 || u.length > 0;
  });
}

/**
 * Typed notes and image OCR are separate in the notepad but persisted as
 * `typed + '\n\n' + transcription`. For read-only summary, split on the first `\n\n`
 * when there are handwritten images. If the user typed `\n\n` in their own notes,
 * this split can mis-classify text.
 */
export function splitCombinedMeetingNotes(
  raw: string,
  hasImageNotes: boolean
): { user: string; transcription: string } {
  if (!hasImageNotes || !raw?.trim()) return { user: (raw || '').trim(), transcription: '' };
  const s = raw.trim();
  const i = s.indexOf('\n\n');
  if (i === -1) return { user: s, transcription: '' };
  return { user: s.slice(0, i).trimEnd(), transcription: s.slice(i + 2).trim() };
}

export function normalizeMeetingNotesImageTranscripts(
  rows: MeetingNotesImageTranscriptItem[] | undefined | null
): MeetingNotesImageTranscriptItem[] {
  if (!rows?.length) return [];
  return rows.filter((r) => String(r?.transcribedText ?? '').trim().length > 0);
}

/**
 * Read meeting notes + image OCR arrays from GET past-meeting / list payloads.
 * Backend may place fields on the document root, under `summary`, under `notes`, or use snake_case.
 */
export function extractPastMeetingNotesFields(meeting: any): {
  meetingNotes: string;
  meetingNotesImages: string[];
  transcriptsRaw: unknown;
} {
  const m = meeting ?? {};
  const s = m.summary && typeof m.summary === 'object' ? m.summary : {};
  const n = m.notes && typeof m.notes === 'object' ? m.notes : {};

  const meetingNotes =
    m.meetingNotes ??
    s.meetingNotes ??
    m.meeting_notes ??
    s.meeting_notes ??
    n.meetingNotes ??
    n.meeting_notes ??
    '';

  const meetingNotesImages =
    m.meetingNotesImages ??
    s.meetingNotesImages ??
    m.meeting_notes_images ??
    s.meeting_notes_images ??
    n.meetingNotesImages ??
    n.meeting_notes_images;

  const transcriptsRaw =
    m.meetingNotesImageTranscripts ??
    m.meeting_notes_image_transcripts ??
    s.meetingNotesImageTranscripts ??
    s.meeting_notes_image_transcripts ??
    n.meetingNotesImageTranscripts ??
    n.meeting_notes_image_transcripts;

  return {
    meetingNotes: typeof meetingNotes === 'string' ? meetingNotes : String(meetingNotes ?? ''),
    meetingNotesImages: Array.isArray(meetingNotesImages) ? meetingNotesImages : [],
    transcriptsRaw,
  };
}

/** Normalize API rows (camelCase or snake_case fields) into client transcript items. */
export function normalizeApiMeetingNotesImageTranscripts(rows: unknown): MeetingNotesImageTranscriptItem[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((row: any) => ({
      imageUrl: row.imageUrl ?? row.image_url,
      transcribedText: String(row.transcribedText ?? row.transcribed_text ?? '').trim(),
      shortDescription: row.shortDescription ?? row.short_description,
    }))
    .filter((r) => r.transcribedText.length > 0);
}

export function joinImageTranscriptsForDisplay(
  transcripts: MeetingNotesImageTranscriptItem[] | undefined | null
): string {
  if (!transcripts?.length) return '';
  return transcripts
    .map((t) => {
      const title = t.shortDescription?.trim() || 'Transcribed notes';
      const txt = String(t.transcribedText ?? '').trim();
      return `${title}\n\n${txt}`;
    })
    .join('\n\n---\n');
}

/**
 * Split stored transcription string into blocks (same shape as NotesEditorModal).
 * First segment before `\n\n` is the per-block title from the backend / OCR.
 */
export function parseTranscriptionStorageBlocks(raw: string): { title: string; body: string }[] {
  if (!raw?.trim()) return [];
  const parts = raw.trim().split('\n\n---\n');
  return parts.map((part) => {
    const idx = part.indexOf('\n\n');
    if (idx === -1) return { title: '', body: part.trim() };
    return { title: part.slice(0, idx).trim(), body: part.slice(idx + 2).trim() };
  });
}

/**
 * UI label for the block heading line. Preserves backend titles; renames standalone "Notes" → "Transcribed notes".
 */
export function formatTranscriptionBlockHeading(storedTitle: string): string {
  const t = storedTitle.trim();
  if (!t) return 'Transcribed notes';
  if (/^notes$/i.test(t)) return 'Transcribed notes';
  return t;
}

/** When backend stores OCR in meetingNotesImageTranscripts, transcription display comes from that array; else legacy split on meetingNotes. */
export function getTranscriptionForDisplay(
  meetingNotes: string,
  meetingNotesImages: string[] | undefined,
  meetingNotesImageTranscripts: MeetingNotesImageTranscriptItem[] | undefined
): string {
  const normalized = normalizeMeetingNotesImageTranscripts(meetingNotesImageTranscripts);
  if (normalized.length > 0) return joinImageTranscriptsForDisplay(normalized);
  return splitCombinedMeetingNotes(String(meetingNotes ?? ''), !!(meetingNotesImages?.length)).transcription;
}

export function getUserNotesForDisplay(
  meetingNotes: string,
  meetingNotesImages: string[] | undefined,
  meetingNotesImageTranscripts: MeetingNotesImageTranscriptItem[] | undefined
): string {
  if (normalizeMeetingNotesImageTranscripts(meetingNotesImageTranscripts).length > 0) {
    return String(meetingNotes ?? '').trim();
  }
  return splitCombinedMeetingNotes(String(meetingNotes ?? ''), !!(meetingNotesImages?.length)).user;
}

export function buildCombinedNotesDisplay(
  meetingNotes: string,
  meetingNotesImages: string[] | undefined,
  meetingNotesImageTranscripts: MeetingNotesImageTranscriptItem[] | undefined
): string {
  const user = getUserNotesForDisplay(meetingNotes, meetingNotesImages, meetingNotesImageTranscripts);
  const trans = getTranscriptionForDisplay(meetingNotes, meetingNotesImages, meetingNotesImageTranscripts);
  if (!trans) return user;
  return user ? `${user}\n\n${trans}` : trans;
}

export function resolveMeetingNotesImageTranscriptsForPayload(
  stored: MeetingNotesImageTranscriptItem[] | undefined,
  transcriptionNotes: string
): MeetingNotesImageTranscriptItem[] {
  const normalized = normalizeMeetingNotesImageTranscripts(stored);
  const joined = joinImageTranscriptsForDisplay(normalized);
  const t = transcriptionNotes.trim();
  if (t !== joined.trim()) {
    return t ? [{ transcribedText: t }] : [];
  }
  return normalized;
}

export function shouldTreatNotesAsSplitForTranscription(
  meetingNotesImages: string[] | undefined,
  meetingNotesImageTranscripts: MeetingNotesImageTranscriptItem[] | undefined
): boolean {
  return !!(meetingNotesImages?.length) || normalizeMeetingNotesImageTranscripts(meetingNotesImageTranscripts).length > 0;
}

/**
 * Split combined notepad string into user vs image-OCR for display/save.
 * When `meetingNotesImageTranscripts` is populated, do NOT use splitCombinedMeetingNotes on the
 * combined string: OCR blocks contain their own `\n\n` (title/body) and the first `\n\n` in the
 * string is not the boundary between user notes and OCR.
 */
export function splitMeetingNotesForRecapDisplay(
  meetingNotesLocal: string,
  meetingNotes: string | undefined,
  meetingNotesImages: string[] | undefined,
  meetingNotesImageTranscripts: MeetingNotesImageTranscriptItem[] | undefined
): { user: string; transcription: string } {
  const raw = String(meetingNotes ?? '');
  const normalized = normalizeMeetingNotesImageTranscripts(meetingNotesImageTranscripts);
  if (normalized.length > 0) {
    const expectedCombined = buildCombinedNotesDisplay(raw, meetingNotesImages, meetingNotesImageTranscripts).trim();
    const localTrim = meetingNotesLocal.trim();
    const expectedUser = getUserNotesForDisplay(raw, meetingNotesImages, meetingNotesImageTranscripts);
    const expectedTrans = getTranscriptionForDisplay(raw, meetingNotesImages, meetingNotesImageTranscripts);

    if (localTrim === expectedCombined || localTrim === '') {
      return { user: expectedUser, transcription: expectedTrans };
    }

    const joined = joinImageTranscriptsForDisplay(normalized).trim();
    if (localTrim === joined) {
      return { user: '', transcription: expectedTrans };
    }
    if (joined && localTrim.endsWith(joined)) {
      let prefix = localTrim.slice(0, localTrim.length - joined.length).trimEnd();
      if (prefix.endsWith('\n\n')) prefix = prefix.slice(0, -2).trimEnd();
      return { user: prefix, transcription: expectedTrans };
    }

    const userPrefix = expectedUser ? `${expectedUser}\n\n` : '';
    if (userPrefix && localTrim.startsWith(userPrefix)) {
      return {
        user: expectedUser,
        transcription: localTrim.slice(userPrefix.length),
      };
    }
    if (!expectedUser && localTrim.length > 0) {
      return { user: '', transcription: localTrim };
    }

    const hasSplit = shouldTreatNotesAsSplitForTranscription(meetingNotesImages, meetingNotesImageTranscripts);
    return splitCombinedMeetingNotes(meetingNotesLocal, hasSplit);
  }

  const hasSplit = shouldTreatNotesAsSplitForTranscription(meetingNotesImages, meetingNotesImageTranscripts);
  return splitCombinedMeetingNotes(meetingNotesLocal, hasSplit);
}

export function resolveNotesAndImageTranscriptsForSave(
  meetingNotesLocal: string,
  meetingNotesImages: string[] | undefined,
  meetingNotesImageTranscripts: MeetingNotesImageTranscriptItem[] | undefined,
  /** Stored user `meetingNotes` from API (required for correct split when OCR array exists) */
  storedUserMeetingNotes?: string
): { meetingNotes: string; meetingNotesImageTranscripts: MeetingNotesImageTranscriptItem[] } {
  const normalized = normalizeMeetingNotesImageTranscripts(meetingNotesImageTranscripts);
  const { user, transcription } = splitMeetingNotesForRecapDisplay(
    meetingNotesLocal,
    storedUserMeetingNotes,
    meetingNotesImages,
    meetingNotesImageTranscripts
  );

  if (normalized.length > 0) {
    const joined = joinImageTranscriptsForDisplay(normalized).trim();
    if (!transcription.trim()) {
      return { meetingNotes: user, meetingNotesImageTranscripts: [] };
    }
    if (transcription.trim() === joined) {
      return { meetingNotes: user, meetingNotesImageTranscripts: normalized };
    }
    return {
      meetingNotes: user,
      meetingNotesImageTranscripts: [{ transcribedText: transcription.trim() }],
    };
  }
  return {
    meetingNotes: user,
    meetingNotesImageTranscripts: transcription.trim()
      ? [{ transcribedText: transcription.trim() }]
      : [],
  };
}
