/**
 * Merge helpers for POST SSE past-meeting-summary streams.
 */

export function pastSummarySseKind(evt: Record<string, unknown>): string {
  const t = evt.type ?? evt.event ?? evt.kind;
  return typeof t === 'string' ? t : '';
}

export function createPastMeetingSummaryShell(params: {
  meetingNotes: string;
  transcriptionNotes: string;
  meetingNotesImages: string[];
  meetingNotesImageTranscripts: unknown[];
}): Record<string, unknown> {
  return {
    summary: {
      title: '',
      overview: '',
      key_points: [],
      participants: [],
      sentiment: '',
      action_items: [],
      formattedAINotes: '',
    },
    transcription: '',
    suggestions: [],
    factChecks: [],
    explanations: [],
    insights: null,
    meetingNotes: params.meetingNotes,
    meetingNotesUser: params.meetingNotes,
    meetingNotesTranscription: params.transcriptionNotes,
    meetingNotesImages: params.meetingNotesImages,
    meetingNotesImageTranscripts: params.meetingNotesImageTranscripts,
  };
}

function ensureSummary(prev: Record<string, unknown>): Record<string, unknown> {
  const s = prev.summary;
  return s && typeof s === 'object' ? { ...(s as Record<string, unknown>) } : {};
}

function stripSseMeta(evt: Record<string, unknown>): Record<string, unknown> {
  const { type: _t, event: _e, kind: _k, ...rest } = evt;
  return rest;
}

function normalizeSuggestionRow(raw: Record<string, unknown>): Record<string, unknown> {
  return {
    title: String(raw.title ?? ''),
    summary: String(raw.summary ?? raw.description ?? ''),
    priority: String(raw.priority ?? ''),
    generated_at: String(raw.generated_at ?? new Date().toISOString()),
    transcription_length:
      typeof raw.transcription_length === 'number' ? raw.transcription_length : 0,
  };
}

function normalizeFactCheckRow(raw: Record<string, unknown>): Record<string, unknown> {
  return {
    statement: String(raw.statement ?? ''),
    verdict: String(raw.verdict ?? ''),
    explanation: String(raw.explanation ?? ''),
    confidence: String(raw.confidence ?? ''),
    ...(typeof raw.is_accurate === 'boolean' ? { is_accurate: raw.is_accurate } : {}),
  };
}

function normalizeExplanationRow(raw: Record<string, unknown>): Record<string, unknown> {
  return {
    topic: String(raw.topic ?? raw.concept ?? ''),
    explanation: String(raw.explanation ?? ''),
    context_relevance: String(raw.context_relevance ?? raw.relevance ?? ''),
  };
}

/** Immutable merge of one SSE event into the in-progress summary object. */
export function mergePastSummarySseEvent(
  prev: Record<string, unknown> | null | undefined,
  evt: Record<string, unknown>
): Record<string, unknown> {
  const kind = pastSummarySseKind(evt);
  const prevObj = prev && typeof prev === 'object' ? prev : {};
  const summary = ensureSummary(prevObj);

  switch (kind) {
    case 'session_start': {
      const idRaw = evt.meetingId ?? evt.meeting_id ?? evt.id;
      if (idRaw == null || String(idRaw).trim() === '') {
        return { ...prevObj };
      }
      const sid = String(idRaw);
      return { ...prevObj, id: sid, _id: sid, meetingId: sid };
    }

    case 'generateMeetingSummary':
    case 'transcript_complete':
    case 'notes_skip':
      return { ...prevObj };

    case 'overview_delta': {
      let piece = '';
      if (typeof evt.text === 'string') piece = evt.text;
      else if (evt.delta != null && typeof evt.delta === 'object') {
        const d = evt.delta as Record<string, unknown>;
        if (typeof d.text === 'string') piece = d.text;
      } else if (typeof evt.delta === 'string') piece = evt.delta;
      const cur = String(summary.overview ?? '');
      return { ...prevObj, summary: { ...summary, overview: cur + piece } };
    }

    case 'overview_complete': {
      const text =
        typeof evt.text === 'string'
          ? evt.text
          : typeof evt.overview === 'string'
            ? evt.overview
            : '';
      return { ...prevObj, summary: { ...summary, overview: text } };
    }

    case 'notes_delta': {
      let piece = '';
      if (typeof evt.text === 'string') piece = evt.text;
      else if (evt.delta != null && typeof evt.delta === 'object') {
        const d = evt.delta as Record<string, unknown>;
        if (typeof d.text === 'string') piece = d.text;
      }
      const curTop = String(prevObj.formattedAINotes ?? '');
      const curSum = String(summary.formattedAINotes ?? '');
      const baseNotes = curTop || curSum;
      const nextNotes = baseNotes + piece;
      return {
        ...prevObj,
        summary: { ...summary, formattedAINotes: nextNotes },
        formattedAINotes: nextNotes,
      };
    }

    case 'notes_complete': {
      const full =
        typeof evt.fullText === 'string'
          ? evt.fullText
          : typeof evt.text === 'string'
            ? evt.text
            : '';
      return {
        ...prevObj,
        summary: { ...summary, formattedAINotes: full },
        formattedAINotes: full,
      };
    }

    case 'summary_field': {
      const fieldRaw = evt.field ?? evt.key;
      if (typeof fieldRaw !== 'string') return { ...prevObj };
      const camelToSnake: Record<string, string> = {
        keyPoints: 'key_points',
        actionItems: 'action_items',
        imageDescriptions: 'image_descriptions',
        whatDidIMiss: 'what_did_i_miss',
      };
      const field = camelToSnake[fieldRaw] ?? fieldRaw;
      let value: unknown = evt.value ?? evt.content ?? evt.payload ?? evt.data;
      if (value === undefined && fieldRaw === 'overview' && typeof evt.overview === 'string') {
        value = evt.overview;
      }
      if (value === undefined) return { ...prevObj };
      return {
        ...prevObj,
        summary: { ...summary, [field]: value },
      };
    }

    case 'action_item': {
      const raw =
        evt.item ?? evt.actionItem ?? evt.action_item ?? stripSseMeta(evt);
      if (!raw || typeof raw !== 'object') return { ...prevObj };
      const items = Array.isArray(summary.action_items)
        ? [...(summary.action_items as unknown[])]
        : [];
      items.push(raw);
      return { ...prevObj, summary: { ...summary, action_items: items } };
    }

    case 'suggestion_item': {
      const raw = evt.item ?? evt.suggestion ?? stripSseMeta(evt);
      if (!raw || typeof raw !== 'object') return { ...prevObj };
      const row = normalizeSuggestionRow(raw as Record<string, unknown>);
      const list = Array.isArray(prevObj.suggestions)
        ? [...(prevObj.suggestions as unknown[])]
        : [];
      list.push(row);
      return { ...prevObj, suggestions: list };
    }

    case 'fact_check_item': {
      const raw = evt.item ?? evt.statement ?? evt.factCheck ?? stripSseMeta(evt);
      if (!raw || typeof raw !== 'object') return { ...prevObj };
      const row = normalizeFactCheckRow(raw as Record<string, unknown>);
      const list = Array.isArray(prevObj.factChecks)
        ? [...(prevObj.factChecks as unknown[])]
        : [];
      list.push(row);
      return { ...prevObj, factChecks: list };
    }

    case 'explanation_item': {
      const raw = evt.item ?? evt.explanation ?? stripSseMeta(evt);
      if (!raw || typeof raw !== 'object') return { ...prevObj };
      const row = normalizeExplanationRow(raw as Record<string, unknown>);
      const list = Array.isArray(prevObj.explanations)
        ? [...(prevObj.explanations as unknown[])]
        : [];
      list.push(row);
      return { ...prevObj, explanations: list };
    }

    case 'transcript_chunk': {
      const piece =
        typeof evt.text === 'string'
          ? evt.text
          : typeof evt.chunk === 'string'
            ? evt.chunk
            : '';
      const cur = String(prevObj.transcription ?? '');
      return { ...prevObj, transcription: cur + piece };
    }

    case 'afk_summary': {
      const payload = evt.payload ?? evt.data ?? evt.afkSummary ?? stripSseMeta(evt);
      const next: Record<string, unknown> = {
        ...prevObj,
        summary: { ...summary },
      };
      if (payload && typeof payload === 'object') {
        const p = payload as Record<string, unknown>;
        for (const [k, v] of Object.entries(p)) {
          if (k === 'summary' && v && typeof v === 'object') {
            next.summary = { ...(next.summary as Record<string, unknown>), ...(v as object) };
          } else {
            next[k] = v;
          }
        }
      }
      return next;
    }

    default:
      return { ...prevObj };
  }
}
