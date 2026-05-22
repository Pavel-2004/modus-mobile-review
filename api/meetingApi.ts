import AsyncStorage from '@react-native-async-storage/async-storage';
import { authApi } from './authApi';
//import { LOCAL_API_BASE } from './config';

export interface MeetingSuggestion {
  title: string;
  summary: string;
  priority: string;
  generated_at: string;
  transcription_length: number;
}

export interface FactCheckStatement {
  statement: string;
  is_accurate: boolean;
  confidence: string;
  explanation: string;
  verdict: string;
}

export interface FactCheckResponse {
  statements: FactCheckStatement[];
  overall_assessment: string;
  checked_at: string;
  transcription_length: number;
}

export interface Explanation {
  concept: string;
  explanation: string;
  relevance?: string;
  /** Present on explain/v2 responses; not separate persisted explanations. */
  key_takeaways?: string[];
}

export interface ExplainResponse {
  explanations: Explanation[];
  summary: string;
  explained_at: string;
  transcription_length: number;
}

/** SSE JSON lines from POST /past-meeting-summary/.../stream */
export interface PastMeetingSummaryStreamCallbacks {
  onEvent: (event: Record<string, unknown>) => void;
  onDone: () => void;
  onError: (message: string) => void;
}

const LEGACY_KEY_TAKEAWAY_TOPIC_RE = /^Key Takeaway\s+\d+$/i;

type ExplainRowInput = {
  concept?: string;
  topic?: string;
  explanation?: string;
  relevance?: string;
  context_relevance?: string;
  key_takeaways?: string[];
};

/**
 * One row per user "Explain" action for persistence/summary counts.
 * Merges legacy rows whose concept/topic was "Key Takeaway n" into the previous row.
 */
export function explanationsToPersistentRows(
  rows: ExplainRowInput[] | null | undefined
): Array<{ topic: string; explanation: string; context_relevance: string }> {
  const list = (rows || []).map(
    (raw): { concept: string; explanation: string; relevance: string; key_takeaways?: string[] } => ({
      concept: String(raw.concept ?? raw.topic ?? '').trim(),
      explanation: String(raw.explanation ?? ''),
      relevance: String(raw.relevance ?? raw.context_relevance ?? ''),
      key_takeaways: raw.key_takeaways,
    })
  );

  if (list.length === 0) return [];

  if (list.length === 1 && Array.isArray(list[0].key_takeaways) && list[0].key_takeaways!.length > 0) {
    const e = list[0];
    const takeawaysBlock = e.key_takeaways!.map((t, i) => `${i + 1}. ${t}`).join('\n');
    return [
      {
        topic: e.concept || 'Explanation',
        explanation: `${e.explanation}${PERSISTED_EXPLANATION_KEY_TAKEAWAYS_DELIM}${takeawaysBlock}`,
        context_relevance: e.relevance,
      },
    ];
  }

  const merged: typeof list = [];
  for (const ex of list) {
    const concept = ex.concept;
    if (LEGACY_KEY_TAKEAWAY_TOPIC_RE.test(concept) && merged.length > 0) {
      const prev = merged[merged.length - 1];
      prev.explanation = `${prev.explanation}\n\n• ${ex.explanation}`;
    } else {
      merged.push({ ...ex });
    }
  }

  return merged.map((e) => ({
    topic: e.concept || 'Explanation',
    explanation: e.explanation,
    context_relevance: e.relevance,
  }));
}

/** Written by {@link explanationsToPersistentRows} when folding `key_takeaways` into one stored `explanation` string. */
export const PERSISTED_EXPLANATION_KEY_TAKEAWAYS_DELIM = '\n\nKey takeaways:\n';

export function splitPersistedExplanationMainAndTakeaways(explanation: string): {
  main: string;
  takeaways: string | null;
} {
  const raw = String(explanation ?? '');
  const idx = raw.indexOf(PERSISTED_EXPLANATION_KEY_TAKEAWAYS_DELIM);
  if (idx === -1) {
    return { main: raw, takeaways: null };
  }
  return {
    main: raw.slice(0, idx).trimEnd(),
    takeaways: raw.slice(idx + PERSISTED_EXPLANATION_KEY_TAKEAWAYS_DELIM.length).trim() || null,
  };
}

/** Non-empty lines inside the takeaways block (after {@link splitPersistedExplanationMainAndTakeaways}). */
export function splitPersistedTakeawayLines(takeawaysBlock: string): string[] {
  return String(takeawaysBlock ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

/** One line → topic-style index title + body (matches summary explain card hierarchy). */
export function takeawayLineTitleAndBody(line: string, fallbackIndex: number): { title: string; body: string } {
  const trimmed = String(line ?? '').trim();
  const m = trimmed.match(/^(\d+)\.\s*(.+)$/);
  if (m) {
    return { title: `${m[1]}.`, body: m[2].trim() };
  }
  return { title: `${fallbackIndex}.`, body: trimmed };
}

export interface GenerateSuggestionRequest {
  transcription: string;
  usedTitles?: string[];
  sessionId?: string;
  contextId?: string;
  maxWordCount?: number;
}

export interface TranscriptRequestEntry {
  speaker?: number;
  text: string;
  timestamp?: string;
}

export interface FactCheckRequest {
  transcripts: Array<string | TranscriptRequestEntry>;
  lookback?: number;
  contextId?: string;
}

export interface ExplainRequest {
  transcripts: Array<string | TranscriptRequestEntry>;
  lookback?: number;
  contextId?: string;
}

export type MeetingExplainRequest = ExplainRequest;
export type MeetingFactCheckRequest = FactCheckRequest;
export type MeetingSuggestionRequest = GenerateSuggestionRequest;

export interface ActionItem {
  _id?: string;
  id?: string;
  action: string;
  owner?: string;
  completed?: boolean;
}

/** OCR / image note transcripts stored separately from user meetingNotes (backend source of truth). */
export interface MeetingNotesImageTranscriptItem {
  imageUrl?: string;
  transcribedText: string;
  shortDescription?: string;
}

/** One append-only entry from POST .../format-notes (template-specific regenerations). */
export interface FormattedPromptNoteEntry {
  summaryPromptId: string;
  content: string;
  createdAt: string;
}

export function extractSavedMeetingIdFromResponse(response: unknown): string | null {
  if (!response || typeof response !== 'object') return null;
  const root = response as Record<string, unknown>;
  const data =
    root.data && typeof root.data === 'object'
      ? (root.data as Record<string, unknown>)
      : null;
  const candidate =
    (data?.meetingId as unknown) ??
    (data?.meeting_id as unknown) ??
    (data?.id as unknown) ??
    root.meetingId ??
    root.meeting_id ??
    root.id;
  if (candidate == null) return null;
  const id = String(candidate).trim();
  return id !== '' ? id : null;
}

export function extractContinuedFromMeetingIdFromResponse(response: unknown): string | null {
  if (!response || typeof response !== 'object') return null;
  const root = response as Record<string, unknown>;
  const data =
    root.data && typeof root.data === 'object'
      ? (root.data as Record<string, unknown>)
      : null;
  const candidate =
    (data?.continuedFromMeetingId as unknown) ??
    root.continuedFromMeetingId;
  if (candidate == null) return null;
  const id = String(candidate).trim();
  return id !== '' ? id : null;
}

export function normalizeFormattedPromptNotesHistory(raw: unknown): FormattedPromptNoteEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: FormattedPromptNoteEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const idRaw = o.summaryPromptId;
    let summaryPromptId = '';
    if (typeof idRaw === 'string') summaryPromptId = idRaw;
    else if (idRaw && typeof idRaw === 'object' && '_id' in idRaw) {
      summaryPromptId = String((idRaw as { _id?: unknown })._id ?? '');
    }
    if (!summaryPromptId) continue;
    const content = typeof o.content === 'string' ? o.content : '';
    let createdAt = '';
    if (typeof o.createdAt === 'string') createdAt = o.createdAt;
    else if (o.createdAt instanceof Date) createdAt = o.createdAt.toISOString();
    else if (o.createdAt != null) {
      const t = new Date(o.createdAt as string | number).getTime();
      if (!Number.isNaN(t)) createdAt = new Date(t).toISOString();
    }
    if (!createdAt) createdAt = new Date().toISOString();
    out.push({ summaryPromptId, content, createdAt });
  }
  return out;
}

/** Desktop `resumeMeta` — routing for continue vs new session. */
export type ContinueMeetingResumeMeta = {
  resumeSource: 'past' | 'saved';
  promotedToSummaryId?: string | null;
  linkedSavedMeetingId?: string | null;
};

export interface PastMeetingListItem {
  id: string;
  summary: {
    title: string;
    overview: string;
    key_points: string[];
    action_items: ActionItem[];
    participants: string[];
    sentiment?: string;
    generated_at?: string;
    formattedAINotes?: string;
  };
  formattedAINotes?: string;
  formattedPromptNotesHistory?: FormattedPromptNoteEntry[];
  speakerLabels?: Record<string, string>;
  contextId?: string | { _id: string; title?: string; name?: string } | null; 
  transcription: string;
  transcription_length: number;
  duration_seconds: number;
  suggestions: Array<{ title: string; summary: string; priority?: string }>;
  factChecks: Array<{ statement: string; verdict: string; explanation: string; confidence?: string }>;
  explanations: Array<{ topic: string; explanation: string; context_relevance?: string }>;
  insights_counts?: {
    suggestions?: number;
    fact_checks?: number;
    explanations?: number;
  };
  createdAt: string;
  updatedAt: string;
  meetingNotes?: string;
  meetingNotesImages?: string[];
  meetingNotesImageTranscripts?: MeetingNotesImageTranscriptItem[];
  preferredMeetingTitleForResume?: string | null;
  resumeMeta?: ContinueMeetingResumeMeta;
  isSavedMeeting?: boolean;
  linkedSavedMeetingId?: string | null;
  promotedToSummaryId?: string | null;
}

/**
 * One row from GET /api/meeting/past-meetings/v2 (lightweight list).
 * Full notes, transcript, and structured summary come from GET /past-meetings/:id.
 */
export interface PastMeetingCompactListItem {
  id: string;
  meetingId: string;
  createdAt: string;
  /** Calendar date in UTC (YYYY-MM-DD); optional for grouping when the API omits it. */
  dateKeyUtc: string;
  title: string;
  /** Truncated overview preview (API field `summary` is a string on v2). */
  summaryOverviewPreview: string;
}

export interface PastMeetingsListResponse {
  meetings: PastMeetingCompactListItem[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    pages: number;
    has_next: boolean;
  };
}

export class MeetingApi {
  private baseUrl: string;

  constructor() {
    this.baseUrl = authApi.getBaseUrl();
  }

  /**
   * Generate a meeting suggestion based on transcription.
   * Pass options.signal to cancel the request when the meeting session ends (avoids applying stale suggestions).
   * Pass options.languageCode (BCP 47, e.g. en, es, fr) so generated titles/summary match the user's UI language.
   */
  async generateSuggestion(
    request: GenerateSuggestionRequest,
    options?: { signal?: AbortSignal; languageCode?: string }
  ): Promise<MeetingSuggestion> {
    try {
      const fullUrl = `${this.baseUrl}/api/meeting/generate-suggestion`;
      const requestStartTime = Date.now();
      const logRef =
        Math.random().toString(36).substring(2, 6) +
        Math.random().toString(36).substring(2, 6);
      const logRefId = logRef.slice(0, 4);

      console.log('[Request Start]', new Date(requestStartTime).toISOString(), 'logRef:', logRefId);

      const lc = options?.languageCode;
      const payloadWithLogRef = {
        ...request,
        logRef: logRefId,
        ...(lc != null && String(lc).trim() !== '' ? { languageCode: String(lc).trim() } : {}),
      };

      const response = await authApi.authenticatedFetch(fullUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payloadWithLogRef),
        signal: options?.signal,
      });

      if (!response.ok) {
        let errorMessage = `HTTP error! status: ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.error || errorMessage;
        } catch (parseError) {
          // If we can't parse the error response, use the status text
          errorMessage = response.statusText || errorMessage;
        }
        console.error('❌ Generate suggestion API error:', errorMessage, 'Status:', response.status, 'logRef:', logRefId);
        throw new Error(errorMessage);
      }

      const requestEndTime = Date.now();
      console.log('[Request End]', new Date(requestEndTime).toISOString(), 'logRef:', logRefId);
      console.log(`[Request Duration] ${(requestEndTime - requestStartTime) / 1000} seconds`, 'logRef:', logRefId);

      const data = await response.json();
      console.log('🌐 API response data:', data);
      return data.data;
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        console.log('🛑 Suggestion request aborted (session ended)');
        throw error;
      }
      console.error('❌ Network error in generateSuggestion:', error);
      if (error instanceof TypeError && error.message.includes('fetch')) {
        throw new Error('Network error: Unable to connect to server. Please check your internet connection and ensure the server is running.');
      }
      throw error;
    }
  }

  /**
   * Fact-check recent statements in transcription
   * @param languageCode optional BCP 47 tag for model output language (matches UI locale when provided).
   */
  async factCheck(request: FactCheckRequest, languageCode?: string): Promise<FactCheckResponse> {
    try {
      console.log('🌐 meetingApi.factCheck →', `${this.baseUrl}/api/meeting/fact-check/v2`, {
        lookback: request.lookback,
        transcriptTurns: Array.isArray(request.transcripts) ? request.transcripts.length : 0,
        contextId: request.contextId,
      });

      const body = {
        ...request,
        ...(languageCode != null && String(languageCode).trim() !== ''
          ? { languageCode: String(languageCode).trim() }
          : {}),
      };

      const response = await authApi.authenticatedFetch(`${this.baseUrl}/api/meeting/fact-check/v2`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        let errorMessage = `Fact check failed (status ${response.status})`;
        try {
          const errorData = await response.json();
          const apiMessage = errorData?.error || errorData?.message;
          if (apiMessage) {
            errorMessage = apiMessage;
          }
        } catch {
          // Ignore parse failures and fall back to default error message.
        }

        if (/no suitable transcript statement/i.test(errorMessage)) {
          errorMessage = 'We couldn’t find a recent statement to fact check. Try increasing the lookback or continuing the discussion.';
        }

        throw new Error(errorMessage);
      }

      const data = await response.json();
      const result = data.data;

      if (!result) {
        throw new Error('Fact check response was empty. Please try again.');
      }

      const normalizedVerdict = (result.verdict || '').toLowerCase();
      const verdictLabel = normalizedVerdict
        ? normalizedVerdict
            .split('_')
            .map((part: string) => part.charAt(0).toUpperCase() + part.slice(1))
            .join(' ')
        : 'Needs Review';

      return {
        statements: [
          {
            statement: result.statement,
            is_accurate: normalizedVerdict === 'true' || normalizedVerdict === 'accurate',
            confidence: result.accuracy_percent != null ? `${result.accuracy_percent}%` : 'N/A',
            explanation: result.explanation,
            verdict: verdictLabel,
          },
        ],
        overall_assessment: verdictLabel,
        checked_at: result.checked_at,
        transcription_length: result.statement_length,
      };
    } catch (error) {
      console.error('❌ Fact check error:', error);
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Something went wrong while performing the fact check. Please try again.');
    }
  }

  /**
   * Explain recent concepts and terms in transcription
   * @param languageCode optional BCP 47 tag for model output language (matches UI locale when provided).
   */
  async explain(request: ExplainRequest, languageCode?: string): Promise<ExplainResponse> {
    try {
      console.log('🌐 meetingApi.explain →', `${this.baseUrl}/api/meeting/explain/v2`, {
        lookback: request.lookback,
        transcriptTurns: Array.isArray(request.transcripts) ? request.transcripts.length : 0,
        contextId: request.contextId,
      });

      const body = {
        ...request,
        ...(languageCode != null && String(languageCode).trim() !== ''
          ? { languageCode: String(languageCode).trim() }
          : {}),
      };

      const response = await authApi.authenticatedFetch(`${this.baseUrl}/api/meeting/explain/v2`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        let errorMessage = `Explain failed (status ${response.status})`;
        try {
          const errorData = await response.json();
          const apiMessage = errorData?.error || errorData?.message;
          if (apiMessage) {
            errorMessage = apiMessage;
          }
        } catch {
          // Ignore parse failures and fall back to default error message.
        }

        if (/no suitable transcript statement/i.test(errorMessage)) {
          errorMessage = 'We couldn’t find anything to explain. Try adding more recent conversation or increasing the lookback.';
        }

        throw new Error(errorMessage);
      }

      const data = await response.json();
      const result = data.data;

      if (!result) {
        throw new Error('Explain response was empty. Please try again.');
      }

      const takeaways = Array.isArray(result.key_takeaways) ? result.key_takeaways : [];
      const explanations: Explanation[] = [
        {
          concept: result.statement,
          explanation: result.explanation,
          relevance: result.context_relevance,
          ...(takeaways.length ? { key_takeaways: takeaways } : {}),
        },
      ];
      return {
        summary: result.explanation,
        explanations,
        explained_at: result.explained_at,
        transcription_length: result.statement_length ?? result.explanation?.length ?? 0,
      };
    } catch (error) {
      console.error('❌ Explain error:', error);
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Something went wrong while generating the explain result. Please try again.');
    }
  }

  /**
   * Poll meeting status when summary is generated asynchronously.
   * GET /meetings/{meetingId}/status
   */
  async getMeetingStatus(meetingId: string): Promise<{
    status: 'processing' | 'ready' | 'failed';
    data?: {
      status: string;
      summary?: { formattedAINotes?: string; overview?: string; [key: string]: any };
      meetingNotes?: string;
      meetingId?: string;
      [key: string]: any;
    };
  }> {
    const response = await authApi.authenticatedFetch(
      `${this.baseUrl}/api/meeting/meetings/${meetingId}/status`,
      {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      }
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
    }

    const json = await response.json();
    const status = json.status ?? json.data?.status ?? 'processing';
    const data = json.data ?? json;
    return { status, data };
  }

  /**
   * Append template-formatted AI notes (does not change formattedAINotes).
   * POST /past-meetings/{meetingId}/format-notes — summaryPromptId required.
   * @param languageCode optional BCP 47 tag for generated note language (same contract as other meeting AI endpoints).
   */
  async regenerateFormatNotes(
    meetingId: string,
    summaryPromptId: string,
    languageCode?: string
  ): Promise<{ formattedPromptNotesHistory: FormattedPromptNoteEntry[] }> {
    const body = {
      summaryPromptId,
      ...(languageCode != null && String(languageCode).trim() !== ''
        ? { languageCode: String(languageCode).trim() }
        : {}),
    };
    const response = await authApi.authenticatedFetch(
      `${this.baseUrl}/api/meeting/past-meetings/${meetingId}/format-notes`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
    }

    const json = await response.json();
    const payload = json.data ?? json;
    const rawHistory = payload.formattedPromptNotesHistory ?? json.formattedPromptNotesHistory;
    return {
      formattedPromptNotesHistory: normalizeFormattedPromptNotesHistory(rawHistory),
    };
  }

  /**
   * Store summary for past meeting (local prototype endpoint)
   * @param languageCode optional UI language (e.g. en, es, fr) for server-side copy/locale
   */
  async storePastMeetingSummary(payload: any, languageCode?: string): Promise<any> {
    const body = {
      ...payload,
      ...(languageCode != null && String(languageCode).trim() !== '' ? { languageCode: String(languageCode).trim() } : {}),
    };
    const response = await authApi.authenticatedFetch(`${this.baseUrl}/api/meeting/past-meeting-summary/store`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
    }

    return response.json();
  }

  /**
   * Email summary for past meeting (local prototype endpoint)
   * @param languageCode optional UI language (e.g. en, es, fr) for server-side copy/locale
   */
  async emailPastMeetingSummary(payload: any, languageCode?: string): Promise<any> {
    const body = {
      ...payload,
      ...(languageCode != null && String(languageCode).trim() !== '' ? { languageCode: String(languageCode).trim() } : {}),
    };
    const response = await authApi.authenticatedFetch(`${this.baseUrl}/api/meeting/past-meeting-summary`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
    }

    return response.json();
  }

  /**
   * POST with SSE response body; uses XHR for incremental chunks on React Native.
   */
  private streamSsePost(
    url: string,
    body: Record<string, unknown>,
    callbacks: PastMeetingSummaryStreamCallbacks,
    signal?: AbortSignal
  ): Promise<void> {
    return new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };

      let sawDoneLine = false;
      let doneCallbackFired = false;
      const fireDone = () => {
        if (doneCallbackFired) return;
        doneCallbackFired = true;
        callbacks.onDone();
      };

      void (async () => {
        try {
          const token = await authApi.getToken();
          if (!token) {
            callbacks.onError('No authentication token found');
            finish();
            return;
          }
          if (signal?.aborted) {
            finish();
            return;
          }

          const xhr = new XMLHttpRequest();
          let buffer = '';
          let lastProcessedLength = 0;

          const processChunk = () => {
            try {
              const text = (xhr.responseText ?? '').replace(/\r\n/g, '\n');
              if (text.length <= lastProcessedLength) return;
              const newPart = text.slice(lastProcessedLength);
              lastProcessedLength = text.length;
              buffer += newPart;
              const lines = buffer.split('\n');
              buffer = lines.pop() ?? '';
              for (const line of lines) {
                const trimmed = line.trimEnd();
                if (!trimmed.startsWith('data:')) continue;
                const payload = trimmed.slice(5).trimStart();
                if (payload.startsWith(':')) continue;
                if (payload === '[DONE]') {
                  sawDoneLine = true;
                  fireDone();
                  finish();
                  return;
                }
                try {
                  const parsed = JSON.parse(payload) as Record<string, unknown>;
                  if (parsed?.error != null) {
                    const msg =
                      typeof parsed.error === 'string'
                        ? parsed.error
                        : JSON.stringify(parsed.error);
                    callbacks.onError(msg);
                    finish();
                    return;
                  }
                  callbacks.onEvent(parsed);
                } catch {
                  // ignore non-JSON fragments
                }
              }
            } catch {
              // ignore
            }
          };

          const onAbort = () => {
            xhr.abort();
          };
          signal?.addEventListener('abort', onAbort);

          xhr.onreadystatechange = () => {
            if (xhr.readyState === 3 || xhr.readyState === 4) {
              processChunk();
              if (xhr.readyState === 4) {
                signal?.removeEventListener('abort', onAbort);
                if (signal?.aborted) {
                  finish();
                  return;
                }
                if (xhr.status === 401) {
                  void authApi.logout();
                  if (!sawDoneLine && !settled) {
                    callbacks.onError('Session expired. Please log in again.');
                  }
                  finish();
                  return;
                }
                if (xhr.status >= 400) {
                  if (!sawDoneLine && !settled) {
                    callbacks.onError(`HTTP error ${xhr.status}`);
                  }
                  finish();
                  return;
                }
                if (!sawDoneLine && buffer.trim()) {
                  const tail = buffer.replace(/\r\n/g, '\n');
                  buffer = '';
                  for (const line of tail.split('\n')) {
                    const trimmed = line.trimEnd();
                    if (!trimmed.startsWith('data:')) continue;
                    const payload = trimmed.slice(5).trimStart();
                    if (payload === '[DONE]') {
                      sawDoneLine = true;
                      fireDone();
                      break;
                    }
                    try {
                      const parsed = JSON.parse(payload) as Record<string, unknown>;
                      if (parsed?.error != null) {
                        const msg =
                          typeof parsed.error === 'string'
                            ? parsed.error
                            : JSON.stringify(parsed.error);
                        callbacks.onError(msg);
                        finish();
                        return;
                      }
                      callbacks.onEvent(parsed);
                    } catch {
                      // ignore
                    }
                  }
                }
                if (!sawDoneLine && !settled) {
                  fireDone();
                }
                finish();
              }
            }
          };

          xhr.onprogress = () => processChunk();

          xhr.onerror = () => {
            signal?.removeEventListener('abort', onAbort);
            if (signal?.aborted) {
              finish();
              return;
            }
            if (!settled) {
              callbacks.onError('Network error');
            }
            finish();
          };

          xhr.open('POST', url);
          xhr.setRequestHeader('Content-Type', 'application/json');
          xhr.setRequestHeader('Accept', 'text/event-stream');
          xhr.setRequestHeader('Authorization', `Bearer ${token}`);
          xhr.send(JSON.stringify(body));
        } catch (e) {
          callbacks.onError(e instanceof Error ? e.message : 'Unknown error');
          finish();
        }
      })();
    });
  }

  /**
   * Stream past-meeting summary pipeline without email (store only).
   */
  async streamPastMeetingSummaryStore(
    payload: Record<string, unknown>,
    languageCode: string | undefined,
    callbacks: PastMeetingSummaryStreamCallbacks,
    signal?: AbortSignal
  ): Promise<void> {
    const body = {
      ...payload,
      ...(languageCode != null && String(languageCode).trim() !== ''
        ? { languageCode: String(languageCode).trim() }
        : {}),
    };
    const url = `${this.baseUrl}/api/meeting/past-meeting-summary/store/stream`;
    return this.streamSsePost(url, body, callbacks, signal);
  }

  /**
   * Stream past-meeting summary pipeline including email send (same behavior as non-stream POST).
   */
  async streamPastMeetingSummarySend(
    payload: Record<string, unknown>,
    languageCode: string | undefined,
    callbacks: PastMeetingSummaryStreamCallbacks,
    signal?: AbortSignal
  ): Promise<void> {
    const body = {
      ...payload,
      ...(languageCode != null && String(languageCode).trim() !== ''
        ? { languageCode: String(languageCode).trim() }
        : {}),
    };
    const url = `${this.baseUrl}/api/meeting/past-meeting-summary/stream`;
    return this.streamSsePost(url, body, callbacks, signal);
  }

  /**
   * Finalize a past-meeting summary without sending an email (alternate to
   * {@link emailPastMeetingSummary}). Same payload shape.
   */
  async storePastMeetingSummaryNoEmail(payload: any): Promise<any> {
    const response = await authApi.authenticatedFetch(
      `${this.baseUrl}/api/meeting/past-meeting-summary-no-email`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
    }

    return response.json();
  }

  /**
   * Generate a summary for a single AFK moment.
   *
   * Frontend-driven AFK: client owns the `afkSummaryId`; server resolves the
   * window from the saved/past meeting transcripts. Per spec, on a 404 returned
   * immediately after autosave we retry once after a short delay.
   */
  async postAfkMomentSummary(
    payload: {
      meetingId: string;
      afkSummaryId: string;
      languageCode?: string;
    },
    options?: { retryOn404?: boolean; retryDelayMs?: number }
  ): Promise<{
    afkMoment?: Record<string, unknown>;
    afkMoments?: Record<string, unknown>[];
    [key: string]: unknown;
  }> {
    const url = `${this.baseUrl}/api/meeting/afk-moments/summary`;
    const body = JSON.stringify({
      meetingId: payload.meetingId,
      afkSummaryId: payload.afkSummaryId,
      languageCode: payload.languageCode ?? 'en-US',
    });
    const retryOn404 = options?.retryOn404 ?? true;
    const retryDelayMs = options?.retryDelayMs ?? 600;

    const send = async () => {
      return authApi.authenticatedFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
    };

    let response = await send();
    if (response.status === 404 && retryOn404) {
      await new Promise((r) => setTimeout(r, retryDelayMs));
      response = await send();
    }

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(
        errorData.error || `Failed to generate AFK summary (status ${response.status})`
      );
    }

    const json = await response.json();
    return json.data ?? json;
  }

  /**
   * Fetch paginated list of past meetings (compact rows).
   * Uses GET /api/meeting/past-meetings/v2 — call {@link getPastMeeting} for full notes and transcript.
   */
  async getPastMeetings(
    page: number = 1,
    limit: number = 20,
    options?: { translationPrefs?: string | null }
  ): Promise<PastMeetingsListResponse> {
    let url = `${this.baseUrl}/api/meeting/past-meetings/v2?page=${page}&limit=${limit}`;
    const tp = options?.translationPrefs;
    if (typeof tp === 'string' && tp.trim() !== '') {
      url += `&translationPrefs=${encodeURIComponent(tp)}`;
    }
    const response = await authApi.authenticatedFetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    const rawMeetings = data.data?.meetings ?? [];
    const meetings: PastMeetingCompactListItem[] = rawMeetings.map((m: Record<string, unknown>) => {
      const idRaw = m.id ?? m.meetingId;
      const id = idRaw != null ? String(idRaw) : '';
      const meetingIdRaw = m.meetingId ?? m.id;
      const meetingId = meetingIdRaw != null ? String(meetingIdRaw) : id;
      const createdAt = typeof m.createdAt === 'string' ? m.createdAt : '';
      const dateKeyUtc = typeof m.dateKeyUtc === 'string' ? m.dateKeyUtc : '';
      const title = typeof m.title === 'string' ? m.title : '';
      const summaryRaw = m.summary;
      const summaryOverviewPreview =
        typeof summaryRaw === 'string' ? summaryRaw : typeof summaryRaw === 'object' && summaryRaw && 'overview' in summaryRaw
          ? String((summaryRaw as { overview?: unknown }).overview ?? '')
          : '';
      return {
        id,
        meetingId,
        createdAt,
        dateKeyUtc,
        title,
        summaryOverviewPreview,
      };
    });

    return {
      meetings,
      pagination: data.data.pagination,
    };
  }

  /**
   * Fetch detail for a specific past meeting
   */
  async getPastMeeting(meetingId: string): Promise<PastMeetingListItem> {
    const response = await authApi.authenticatedFetch(`${this.baseUrl}/api/meeting/past-meetings/${meetingId}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    return data.data;
  }

  /**
   * Update past meeting notes (PATCH).
   * Debounce and avoid duplicates on the caller side.
   */
  async updatePastMeetingNotes(
    meetingId: string,
    body: { meetingNotes?: string; meetingNotesImageTranscripts?: MeetingNotesImageTranscriptItem[] }
  ): Promise<any> {
    const response = await authApi.authenticatedFetch(
      `${this.baseUrl}/api/meeting/past-meetings/${meetingId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
    }

    return response.json();
  }

  /**
   * Share a past meeting with someone via email
   * @param languageCode optional UI language (e.g. en, es, fr) for server-side copy/locale
   */
  async shareMeeting(meetingId: string, email: string, recipientName?: string, languageCode?: string): Promise<any> {
    const lc =
      languageCode != null && String(languageCode).trim() !== '' ? String(languageCode).trim() : undefined;
    const response = await authApi.authenticatedFetch(`${this.baseUrl}/api/meeting/past-meetings/${meetingId}/share`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        recipientName: recipientName || undefined,
        ...(lc != null ? { languageCode: lc } : {}),
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
    }

    return response.json();
  }

  /**
   * Create a saved meeting (for auto-save during active meeting)
   */
  async createSavedMeeting(payload: {
    meetingId?: string;
    preferredMeetingTitle?: string;
    transcripts: Array<{ timestamp: string; speaker: number; text: string }>;
    suggestions: Array<{ title: string; summary: string; priority: string }>;
    factChecks: Array<{ statement: string; verdict: string; explanation: string; confidence: string }>;
    explanations: Array<{ topic: string; explanation: string; context_relevance: string }>;
    meetingNotes?: string;
    meetingNotesImages?: string[];
    meetingNotesImageTranscripts?: MeetingNotesImageTranscriptItem[];
  }): Promise<any> {
    const response = await authApi.authenticatedFetch(`${this.baseUrl}/api/meeting/saved-meetings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
    }

    return response.json();
  }

  /**
   * Update a saved meeting (for auto-save during active meeting)
   */
  async updateSavedMeeting(meetingId: string, payload: {
    preferredMeetingTitle?: string;
    transcripts: Array<{ timestamp: string; speaker: number; text: string }>;
    suggestions: Array<{ title: string; summary: string; priority: string }>;
    factChecks: Array<{ statement: string; verdict: string; explanation: string; confidence: string }>;
    explanations: Array<{ topic: string; explanation: string; context_relevance: string }>;
    meetingNotes?: string;
    meetingNotesImages?: string[];
    meetingNotesImageTranscripts?: MeetingNotesImageTranscriptItem[];
  }): Promise<any> {
    const response = await authApi.authenticatedFetch(`${this.baseUrl}/api/meeting/saved-meetings/${meetingId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const err = new Error(errorData.error || `HTTP error! status: ${response.status}`) as Error & {
        status?: number;
      };
      err.status = response.status;
      throw err;
    }

    return response.json();
  }

  /**
   * Fetch all saved meetings
   */
  async getSavedMeetings(): Promise<any> {
    const response = await authApi.authenticatedFetch(`${this.baseUrl}/api/meeting/saved-meetings`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    return data.data;
  }

  /**
   * Saved meetings not yet promoted to past-meeting summary (drafts / in progress).
   * Same meeting shape as getSavedMeetings.
   */
  async getUnpromotedSavedMeetings(options?: {
    days?: number;
    page?: number;
    limit?: number;
  }): Promise<{
    meetings: any[];
    pagination: {
      total: number;
      page: number;
      limit: number;
      pages: number;
      has_next?: boolean;
    };
    filter?: { days: number | null };
  }> {
    const params = new URLSearchParams();
    if (options?.days != null) params.set('days', String(options.days));
    if (options?.page != null) params.set('page', String(options.page));
    if (options?.limit != null) params.set('limit', String(options.limit));
    const qs = params.toString();
    const url = `${this.baseUrl}/api/meeting/saved-meetings/unpromoted${qs ? `?${qs}` : ''}`;
    const response = await authApi.authenticatedFetch(url, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    return data.data;
  }

  /**
   * Delete a saved meeting
   */
  async deleteSavedMeeting(meetingId: string): Promise<any> {
    const response = await authApi.authenticatedFetch(`${this.baseUrl}/api/meeting/saved-meetings/${meetingId}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
    }

    return response.json();
  }

  /**
   * Delete an image from a saved meeting (during active meeting).
   * Returns the updated meetingNotesImages array.
   */
  async deleteImageFromSavedMeeting(
    meetingId: string,
    imageUrl: string
  ): Promise<{ meetingNotesImages: string[]; meetingNotesImageTranscripts?: MeetingNotesImageTranscriptItem[] }> {
    const response = await authApi.authenticatedFetch(
      `${this.baseUrl}/api/meeting/saved-meetings/${meetingId}/images`,
      {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: imageUrl }),
      }
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    return {
      meetingNotesImages: data.data?.meetingNotesImages ?? [],
      meetingNotesImageTranscripts: data.data?.meetingNotesImageTranscripts,
    };
  }

  /**
   * Delete an image from a past meeting.
   * Returns the updated meetingNotesImages array.
   */
  async deleteImageFromPastMeeting(
    meetingId: string,
    imageUrl: string
  ): Promise<{ meetingNotesImages: string[]; meetingNotesImageTranscripts?: MeetingNotesImageTranscriptItem[] }> {
    const response = await authApi.authenticatedFetch(
      `${this.baseUrl}/api/meeting/past-meetings/${meetingId}/images`,
      {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: imageUrl }),
      }
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    return {
      meetingNotesImages: data.data?.meetingNotesImages ?? [],
      meetingNotesImageTranscripts: data.data?.meetingNotesImageTranscripts,
    };
  }

  /**
   * Upload an image (base64) to storage.
   * Returns { url, path }. If meetingId is provided, image is stored under meetings/{meetingId}; otherwise under notes/{userId}.
   */
  async uploadImage(imageBase64: string, meetingId?: string): Promise<{ url: string; path: string }> {
    const response = await authApi.authenticatedFetch(`${this.baseUrl}/api/meeting/upload-image`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        image: imageBase64,
        ...(meetingId && { meetingId }),
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `Failed to upload image (status ${response.status})`);
    }

    const data = await response.json();
    if (!data.success || !data.data?.url) {
      throw new Error('Invalid upload response');
    }
    return data.data;
  }

  /**
   * Upload an image with optional transcription (handwritten notes OCR).
   * Returns { url, path } and, when transcribe: true, either { transcribedText } or { noReadableText: true }.
   */
  async uploadImageWithTranscribe(
    imageBase64: string,
    options?: { meetingId?: string; transcribe?: boolean }
  ): Promise<{
    url: string;
    path: string;
    transcribedText?: string;
    shortDescription?: string;
    noReadableText?: boolean;
  }> {
    const response = await authApi.authenticatedFetch(`${this.baseUrl}/api/meeting/upload-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image: imageBase64,
        ...(options?.meetingId && { meetingId: options.meetingId }),
        transcribe: options?.transcribe ?? true,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `Failed to upload image (status ${response.status})`);
    }

    const data = await response.json();
    if (!data.success || !data.data?.url) {
      throw new Error('Invalid upload response');
    }
    return data.data;
  }

  /**
   * Transcribe image only (no upload). Accepts base64 or imageUrl.
   */
  async transcribeImage(params: { image?: string; imageUrl?: string }): Promise<{
    transcribedText?: string;
    noReadableText?: boolean;
  }> {
    const response = await authApi.authenticatedFetch(`${this.baseUrl}/api/meeting/transcribe-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `Failed to transcribe image (status ${response.status})`);
    }

    const data = await response.json();
    if (!data.success || !data.data) {
      throw new Error('Invalid transcribe response');
    }
    return data.data;
  }

  /**
   * Update an action item (mark/unmark as completed).
   * itemId can be _id, id, or numeric index (0, 1, 2...).
   */
  async updateActionItem(meetingId: string, itemId: string | number, completed: boolean): Promise<{
    success: boolean;
    message: string;
    data: { id: string; actionItem: ActionItem; updatedAt: string };
  }> {
    const response = await authApi.authenticatedFetch(
      `${this.baseUrl}/api/meeting/meetings/${meetingId}/action-items/${itemId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed }),
      }
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
    }

    return response.json();
  }

  /**
   * Delete a past meeting summary
   */
  async deletePastMeeting(meetingId: string): Promise<any> {
    const response = await authApi.authenticatedFetch(`${this.baseUrl}/api/meeting/past-meetings/${meetingId}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
    }

    return response.json();
  }

  /**
   * Extract plain text token from SSE payload. Removes "data:" prefix and JSON wrapping
   * so the UI shows a continuous paragraph with real-time typing effect.
   */
  private extractTokenFromPayload(
    data: string,
    onError: (msg: string) => void
  ): string | null {
    if (!data || data === '[DONE]') return null;
    let raw = data.trim();
    if (raw.startsWith('data:')) {
      raw = raw.slice(5).trim();
    }
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.error) {
        onError(parsed.error);
        return null;
      }
      let token = parsed?.content ?? (typeof parsed === 'string' ? parsed : null);
      if (token != null) {
        let str = String(token).replace(/^data:\s*/i, '').trim();
        if (str.startsWith('"') && str.endsWith('"')) {
          try {
            str = JSON.parse(str);
          } catch {
            str = str.slice(1, -1).replace(/\\"/g, '"');
          }
        }
        return str || null;
      }
    } catch {
      const cleaned = raw.replace(/^data:\s*/i, '').trim();
      return cleaned || null;
    }
    return null;
  }

  /**
   * Stream AI response via XMLHttpRequest for React Native (fetch.body.getReader is undefined).
   * XHR fires onprogress/onreadystatechange with partial responseText, enabling real streaming.
   */
  private streamAiViaXHR(
    url: string,
    callbacks: { onToken: (t: string) => void; onDone: () => void; onError: (msg: string) => void },
    signal?: AbortSignal
  ): Promise<void> {
    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      let buffer = '';
      let lastProcessedLength = 0;
      let done = false;

      const processChunk = () => {
        if (done) return;
        try {
          const text = xhr.responseText ?? '';
          if (text.length <= lastProcessedLength) return;
          const newPart = text.slice(lastProcessedLength);
          lastProcessedLength = text.length;
          buffer += newPart;
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6).trim();
              if (data === '[DONE]') {
                done = true;
                callbacks.onDone();
                resolve();
                return;
              }
              const tokenStr = this.extractTokenFromPayload(data, callbacks.onError);
              if (tokenStr) callbacks.onToken(tokenStr);
            }
          }
        } catch {
          // ignore
        }
      };

      xhr.open('GET', url);
      xhr.setRequestHeader('Accept', 'text/event-stream');

      xhr.onprogress = () => processChunk();

      xhr.onreadystatechange = () => {
        if (xhr.readyState === 3 || xhr.readyState === 4) {
          processChunk();
          if (xhr.readyState === 4) {
            if (!done) {
              if (xhr.status >= 400) {
                const errMsg = `HTTP error ${xhr.status}`;
                callbacks.onError(errMsg);
              } else {
                if (buffer.startsWith('data: ')) {
                  const data = buffer.slice(6).trim();
                  if (data && data !== '[DONE]') {
                    const tokenStr = this.extractTokenFromPayload(data, callbacks.onError);
                    if (tokenStr) callbacks.onToken(tokenStr);
                  }
                }
                callbacks.onDone();
              }
            }
            resolve();
          }
        }
      };

      xhr.onerror = () => {
        if (!done) {
          callbacks.onError('Network error');
          done = true;
        }
        resolve();
      };

      if (signal?.aborted) {
        callbacks.onError('Aborted');
        resolve();
        return;
      }
      signal?.addEventListener('abort', () => {
        xhr.abort();
      });

      xhr.send();
    });
  }

  /**
   * Ask AI - SSE stream for questions about meeting transcript.
   * GET /ai-stream?meetingId=...&question=...&access_token=...
   * Uses XHR in React Native (real streaming); fetch+reader on web when available.
   */
  async streamAi(
    meetingId: string,
    question: string,
    callbacks: {
      onToken: (token: string) => void;
      onDone: () => void;
      onError: (message: string) => void;
    },
    options?: { signal?: AbortSignal }
  ): Promise<void> {
    const token = await AsyncStorage.getItem('authToken');
    const params = new URLSearchParams({
      meetingId: String(meetingId),
      question: question.trim(),
      ...(token && { access_token: token }),
    });
    const url = `${this.baseUrl}/api/meeting/ai-stream?${params.toString()}`;

    // React Native: fetch.body.getReader is undefined; use XHR for real incremental streaming.
    // On web, we could use fetch+reader, but XHR works everywhere and ensures streaming.
    try {
      await this.streamAiViaXHR(url, callbacks, options?.signal);
      return;
    } catch (err) {
      if (err instanceof Error) {
        if (err.name === 'AbortError') return;
        callbacks.onError(err.message);
      } else {
        callbacks.onError('Unknown error');
      }
    }
  }

  /** Legacy fetch+reader path – kept for reference but not used (RN has no getReader). */
  private async _streamAiViaFetch(
    url: string,
    callbacks: { onToken: (t: string) => void; onDone: () => void; onError: (msg: string) => void },
    options?: { signal?: AbortSignal }
  ): Promise<void> {
    try {
      const response = await fetch(url, { signal: options?.signal });
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        const errMsg = errData.error || `HTTP error ${response.status}`;
        callbacks.onError(errMsg);
        return;
      }

      const resBody = response.body as { getReader?: () => ReadableStreamDefaultReader<Uint8Array> } | null;
      const reader = resBody?.getReader?.();
      if (!reader) {
        await this.streamAiViaXHR(url, callbacks, options?.signal);
        return;
      }

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6).trim();
            if (data === '[DONE]') {
              callbacks.onDone();
              return;
            }
            const tokenStr = this.extractTokenFromPayload(data, callbacks.onError);
            if (tokenStr) callbacks.onToken(tokenStr);
          }
        }
      }

      if (buffer.startsWith('data: ')) {
        const data = buffer.slice(6).trim();
        if (data && data !== '[DONE]') {
          const tokenStr = this.extractTokenFromPayload(data, callbacks.onError);
          if (tokenStr) callbacks.onToken(tokenStr);
        }
      }
      callbacks.onDone();
    } catch (err) {
      if (err instanceof Error) {
        if (err.name === 'AbortError') return;
        callbacks.onError(err.message);
      } else {
        callbacks.onError('Unknown error');
      }
    }
  }
}

export const meetingApi = new MeetingApi();


/**
 * Replace speaker placeholders (e.g. "Speaker 1", "Speaker 2") in text with actual names from speakerLabels.
 * speakerLabels: { "0": "John", "1": "Sarah" }
 */
export function replaceSpeakerLabelsInText(
  text: string,
  speakerLabels?: Record<string, string> | null
): string {
  if (!text || !speakerLabels || Object.keys(speakerLabels).length === 0) return text;
  let result = text;
  for (const [id, name] of Object.entries(speakerLabels)) {
    const placeholder = new RegExp(`Speaker\\s*${id}\\b`, 'gi');
    result = result.replace(placeholder, name);
  }
  return result;
}