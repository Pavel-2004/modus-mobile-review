/**
 * AFK Mode — frontend-driven on mobile.
 *
 * Single source of truth for AFK shapes, IDs, normalization, and timeline derivation.
 * Mobile owns AFK lifecycle: it generates `afkSummaryId` per AFK session, tags
 * transcript lines with that id, and only requests a summary via REST when the
 * user clicks "View Summary" on a specific section.
 *
 * The WebSocket carries transcripts only (`final_transcript`, `partial_transcript`).
 * Legacy server AFK events (`afk_started`, `afk_ended`, `afk_transcript_entry`,
 * `afk_summary_generating`, `afk_missed_summary`, `afk_ack`, `transcript_marker`)
 * are ignored.
 */

/* ─────────────────── Types ─────────────────── */

/**
 * Canonical transcript line. `transcript` is preferred; `text` is a legacy
 * mirror still accepted by the backend on save.
 */
export interface TranscriptEntry {
  /** Preferred field. */
  transcript: string;
  /** Legacy mirror — also accepted by backend. */
  text?: string;
  speaker?: number | string;
  /** ISO timestamp. */
  timestamp: string;
  /** True when the line occurred during an AFK window. */
  afk?: boolean;
  /** Links the line to an AFK moment. */
  afkSummaryId?: string;
}

export interface AfkSummary {
  overview: string;
  key_points: string[];
  generated_at?: string;
}

export interface AfkMoment {
  afkSummaryId: string;
  startedAt?: string;
  endedAt?: string;
  durationSeconds?: number;
  summary?: AfkSummary | null;
}

/* ─────────────────── Timeline rendering ─────────────────── */

export type AfkTimelineItem =
  | {
      kind: 'speech';
      entry: TranscriptEntry;
      /** Original index in the underlying transcript list. */
      sourceIndex: number;
    }
  | {
      kind: 'afk_start';
      afkSummaryId: string;
      startedAt?: string;
    }
  | {
      kind: 'afk_end';
      afkSummaryId: string;
      endedAt?: string;
      moment?: AfkMoment;
    };

/* ─────────────────── ID generation ─────────────────── */

/**
 * RN-friendly UUID v4 (no native crypto required). Prefixed with `afk-` per spec.
 */
export function generateAfkSummaryId(): string {
  const hex = (n: number) => Math.floor(Math.random() * n).toString(16);
  const block = (size: number) => {
    let s = '';
    while (s.length < size) s += hex(0x10000).padStart(4, '0');
    return s.slice(0, size);
  };
  // RFC 4122 §4.4: version 4, variant 8/9/a/b
  const v = (8 + Math.floor(Math.random() * 4)).toString(16);
  return `afk-${block(8)}-${block(4)}-4${block(3)}-${v}${block(3)}-${block(12)}`;
}

/* ─────────────────── Helpers ─────────────────── */

function toIsoIfDate(value: unknown): string | undefined {
  if (value == null) return undefined;
  if (typeof value === 'string' && value.trim() !== '') return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'number' && !Number.isNaN(value)) {
    return new Date(value).toISOString();
  }
  return undefined;
}

function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value != null) {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function readTranscriptText(o: Record<string, unknown>): string {
  const candidates = [o.transcript, o.text, o.lineText, o.line];
  for (const c of candidates) {
    if (c != null) {
      const s = String(c);
      if (s.trim() !== '') return s;
    }
  }
  return '';
}

function readSpeaker(o: Record<string, unknown>): number | string | undefined {
  const sp = o.speaker ?? o.speakerId;
  if (typeof sp === 'number') return sp;
  if (typeof sp === 'string' && sp.trim() !== '') {
    const n = Number(sp);
    return Number.isFinite(n) ? n : sp;
  }
  return undefined;
}

function readAfkSummaryId(o: Record<string, unknown>): string | undefined {
  const id = o.afkSummaryId ?? o.afk_summary_id ?? o.summaryId;
  if (id == null) return undefined;
  const s = String(id).trim();
  return s ? s : undefined;
}

/* ─────────────────── Dedupe keys ─────────────────── */

/** Stable per-entry key per spec: timestamp + speaker + afk flag + afkSummaryId + text. */
export function transcriptEntryDedupeKey(entry: TranscriptEntry): string {
  const ts = entry.timestamp ?? '';
  const sp = entry.speaker == null ? '' : String(entry.speaker);
  const af = entry.afk ? '1' : '0';
  const sid = entry.afkSummaryId ?? '';
  const text = String(entry.transcript ?? entry.text ?? '').trim();
  return `${ts}|${sp}|${af}|${sid}|${text}`;
}

/** Two moments are the same when their afkSummaryId matches OR (startedAt, endedAt) match. */
export function afkMomentDedupeKey(m: AfkMoment): string {
  if (m.afkSummaryId) return `id:${m.afkSummaryId}`;
  return `win:${m.startedAt ?? ''}|${m.endedAt ?? ''}`;
}

/* ─────────────────── Normalization ─────────────────── */

export function normalizeTranscriptEntry(input: unknown): TranscriptEntry | null {
  if (!input || typeof input !== 'object') return null;
  const o = input as Record<string, unknown>;
  const text = readTranscriptText(o);
  const ts = toIsoIfDate(o.timestamp);
  if (!text || !ts) return null;
  const afkRaw = o.afk ?? o.isAfk ?? o.is_afk;
  const afk = afkRaw === true || afkRaw === 'true' || afkRaw === 1;
  const sid = readAfkSummaryId(o);
  const speaker = readSpeaker(o);
  const entry: TranscriptEntry = {
    transcript: text,
    text,
    timestamp: ts,
  };
  if (speaker !== undefined) entry.speaker = speaker;
  if (afk || sid) {
    entry.afk = !!(afk || sid);
    if (sid) entry.afkSummaryId = sid;
  }
  return entry;
}

export function normalizeAfkSummary(input: unknown): AfkSummary | null {
  if (!input || typeof input !== 'object') return null;
  const o = input as Record<string, unknown>;
  const overview = o.overview != null ? String(o.overview) : '';
  const kpRaw = o.key_points ?? o.keyPoints;
  const key_points = Array.isArray(kpRaw)
    ? kpRaw.map((x) => String(x)).filter((s) => s.trim().length > 0)
    : [];
  const generated_at = toIsoIfDate(o.generated_at ?? o.generatedAt);
  if (!overview && key_points.length === 0 && !generated_at) return null;
  return { overview, key_points, ...(generated_at ? { generated_at } : {}) };
}

export function normalizeAfkMoment(input: unknown): AfkMoment | null {
  if (!input || typeof input !== 'object') return null;
  const o = input as Record<string, unknown>;
  const id = readAfkSummaryId(o);
  if (!id) return null;
  const startedAt = toIsoIfDate(o.startedAt ?? o.started_at ?? o.start);
  const endedAt = toIsoIfDate(o.endedAt ?? o.ended_at ?? o.end);
  let durationSeconds = toFiniteNumber(o.durationSeconds ?? o.duration_seconds);
  if (durationSeconds == null && startedAt && endedAt) {
    const diff = (new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 1000;
    if (Number.isFinite(diff) && diff >= 0) durationSeconds = diff;
  }
  const summary = normalizeAfkSummary(o.summary ?? o.afkSummary ?? null);
  const moment: AfkMoment = { afkSummaryId: id };
  if (startedAt) moment.startedAt = startedAt;
  if (endedAt) moment.endedAt = endedAt;
  if (durationSeconds != null) moment.durationSeconds = durationSeconds;
  moment.summary = summary;
  return moment;
}

/* ─────────────────── Merge / dedupe ─────────────────── */

export function mergeTranscriptEntries(
  ...lists: Array<Iterable<TranscriptEntry> | null | undefined>
): TranscriptEntry[] {
  const out: TranscriptEntry[] = [];
  const seen = new Set<string>();
  for (const list of lists) {
    if (!list) continue;
    for (const e of list) {
      const k = transcriptEntryDedupeKey(e);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(e);
    }
  }
  return out;
}

/** Merges and dedupes by id OR (startedAt,endedAt). Later sources override summary if newer adds one. */
export function mergeAfkMoments(
  ...lists: Array<Iterable<AfkMoment> | null | undefined>
): AfkMoment[] {
  const byKey = new Map<string, AfkMoment>();
  const order: string[] = [];
  for (const list of lists) {
    if (!list) continue;
    for (const m of list) {
      const idKey = m.afkSummaryId ? `id:${m.afkSummaryId}` : '';
      const winKey =
        m.startedAt && m.endedAt ? `win:${m.startedAt}|${m.endedAt}` : '';
      const existingKey = (idKey && byKey.has(idKey) && idKey) ||
        (winKey && byKey.has(winKey) && winKey) ||
        '';
      if (existingKey) {
        const prev = byKey.get(existingKey)!;
        const merged: AfkMoment = {
          ...prev,
          ...m,
          summary: m.summary ?? prev.summary ?? null,
        };
        byKey.set(existingKey, merged);
        if (idKey && idKey !== existingKey) byKey.set(idKey, merged);
        if (winKey && winKey !== existingKey) byKey.set(winKey, merged);
      } else {
        const key = idKey || winKey || `m:${order.length}`;
        byKey.set(key, m);
        if (idKey && idKey !== key) byKey.set(idKey, m);
        if (winKey && winKey !== key) byKey.set(winKey, m);
        order.push(key);
      }
    }
  }
  const seen = new Set<AfkMoment>();
  const out: AfkMoment[] = [];
  for (const key of order) {
    const m = byKey.get(key);
    if (m && !seen.has(m)) {
      seen.add(m);
      out.push(m);
    }
  }
  return out;
}

/* ─────────────────── Extraction (read meeting payload) ─────────────────── */

/**
 * Read meeting data (saved meeting / past meeting / summary response) and produce
 * the canonical AFK shapes. Prefers new fields (`afkMoments`, `transcriptTimeline`,
 * `transcripts`) and falls back to legacy mirrors (`whatDidIMissSummaries`,
 * `what_did_i_miss`, `afkSessions`, `afkTranscriptEntries`). Deduplicates per spec.
 */
export function extractMeetingAfkData(source: unknown): {
  transcripts: TranscriptEntry[];
  afkMoments: AfkMoment[];
} {
  if (!source || typeof source !== 'object') {
    return { transcripts: [], afkMoments: [] };
  }
  const root = source as Record<string, unknown>;
  const summary =
    root.summary && typeof root.summary === 'object'
      ? (root.summary as Record<string, unknown>)
      : null;

  const objects: Array<Record<string, unknown> | null> = [root, summary];

  /* ---- Transcripts (new + legacy) ---- */
  const transcriptBuckets: TranscriptEntry[][] = [];
  for (const obj of objects) {
    if (!obj) continue;
    for (const key of [
      'transcripts',
      'transcriptTimeline',
      'transcript_timeline',
      'transcript',
    ]) {
      const arr = obj[key];
      if (Array.isArray(arr)) {
        const list: TranscriptEntry[] = [];
        for (const raw of arr) {
          const norm = normalizeTranscriptEntry(raw);
          if (norm) list.push(norm);
        }
        if (list.length) transcriptBuckets.push(list);
      }
    }
    // legacy AFK-only transcripts (each entry is implicitly afk:true)
    for (const key of ['afkTranscriptEntries', 'afk_transcript_entries']) {
      const arr = obj[key];
      if (Array.isArray(arr)) {
        const list: TranscriptEntry[] = [];
        for (const raw of arr) {
          const norm = normalizeTranscriptEntry(raw);
          if (norm) {
            list.push({ ...norm, afk: true });
          }
        }
        if (list.length) transcriptBuckets.push(list);
      }
    }
  }

  /* ---- AFK moments (new + legacy) ---- */
  const momentBuckets: AfkMoment[][] = [];
  for (const obj of objects) {
    if (!obj) continue;
    for (const key of ['afkMoments', 'afk_moments']) {
      const arr = obj[key];
      if (Array.isArray(arr)) {
        const list: AfkMoment[] = [];
        for (const raw of arr) {
          const norm = normalizeAfkMoment(raw);
          if (norm) list.push(norm);
        }
        if (list.length) momentBuckets.push(list);
      }
    }
    // Legacy mirrors: `whatDidIMissSummaries` / `what_did_i_miss` (single object) / `afkSessions`
    for (const key of ['whatDidIMissSummaries', 'what_did_i_miss_summaries']) {
      const arr = obj[key];
      if (Array.isArray(arr)) {
        const list: AfkMoment[] = [];
        for (const raw of arr) {
          const norm = normalizeAfkMoment(raw);
          if (norm) list.push(norm);
        }
        if (list.length) momentBuckets.push(list);
      }
    }
    const wim = obj.whatDidIMiss ?? obj.what_did_i_miss;
    if (wim && typeof wim === 'object') {
      const wo = wim as Record<string, unknown>;
      const id = readAfkSummaryId(wo) ?? '';
      const summaryShape = normalizeAfkSummary(wo);
      if (id) {
        const startedAt = toIsoIfDate(wo.startedAt ?? wo.started_at);
        const endedAt = toIsoIfDate(wo.endedAt ?? wo.ended_at);
        momentBuckets.push([
          {
            afkSummaryId: id,
            ...(startedAt ? { startedAt } : {}),
            ...(endedAt ? { endedAt } : {}),
            summary: summaryShape,
          },
        ]);
      } else if (summaryShape) {
        // No id but has a summary — synthesize a stable id from window if present.
        const startedAt = toIsoIfDate(wo.startedAt ?? wo.started_at);
        const endedAt = toIsoIfDate(wo.endedAt ?? wo.ended_at);
        if (startedAt || endedAt) {
          momentBuckets.push([
            {
              afkSummaryId: `legacy-${startedAt ?? ''}-${endedAt ?? ''}`,
              ...(startedAt ? { startedAt } : {}),
              ...(endedAt ? { endedAt } : {}),
              summary: summaryShape,
            },
          ]);
        }
      }
    }
    const sessionsRaw = obj.afkSessions ?? obj.afk_sessions;
    if (Array.isArray(sessionsRaw)) {
      const list: AfkMoment[] = [];
      for (const raw of sessionsRaw) {
        if (!raw || typeof raw !== 'object') continue;
        const r = raw as Record<string, unknown>;
        const startedAt = toIsoIfDate(r.startedAt ?? r.started_at);
        const endedAt = toIsoIfDate(r.endedAt ?? r.ended_at);
        const id = readAfkSummaryId(r) ?? `legacy-${startedAt ?? ''}-${endedAt ?? ''}`;
        if (!startedAt && !endedAt && !readAfkSummaryId(r)) continue;
        list.push({
          afkSummaryId: id,
          ...(startedAt ? { startedAt } : {}),
          ...(endedAt ? { endedAt } : {}),
          summary: null,
        });
      }
      if (list.length) momentBuckets.push(list);
    }
  }

  const mergedMoments = mergeAfkMoments(...momentBuckets);
  const mergedTranscripts = mergeTranscriptEntries(...transcriptBuckets);

  /**
   * Backfill missing `afkSummaryId` for AFK-tagged transcript lines.
   *
   * Some legacy payloads mark transcript rows with `afk: true` but omit the id.
   * Timeline marker rendering relies on an id boundary, so infer it from AFK
   * windows when possible. If we only have one AFK moment, fall back to it.
   */
  const inferAfkSummaryIdForEntry = (entry: TranscriptEntry): string | undefined => {
    if (!entry.afk || entry.afkSummaryId) return entry.afkSummaryId;
    if (mergedMoments.length === 0) return undefined;
    if (mergedMoments.length === 1) return mergedMoments[0].afkSummaryId;

    const tsMs = new Date(entry.timestamp).getTime();
    if (Number.isFinite(tsMs)) {
      for (const m of mergedMoments) {
        const startMs = m.startedAt ? new Date(m.startedAt).getTime() : Number.NaN;
        const endMs = m.endedAt ? new Date(m.endedAt).getTime() : Number.NaN;
        const hasStart = Number.isFinite(startMs);
        const hasEnd = Number.isFinite(endMs);
        if (hasStart && hasEnd && tsMs >= startMs && tsMs <= endMs) {
          return m.afkSummaryId;
        }
        if (hasStart && !hasEnd && tsMs >= startMs) {
          return m.afkSummaryId;
        }
      }
    }
    return undefined;
  };

  const transcriptsWithIds = mergedTranscripts.map((entry) => {
    const inferred = inferAfkSummaryIdForEntry(entry);
    if (!inferred || entry.afkSummaryId === inferred) return entry;
    return {
      ...entry,
      afkSummaryId: inferred,
      afk: true,
    };
  });

  return {
    transcripts: transcriptsWithIds,
    afkMoments: mergedMoments,
  };
}

/* ─────────────────── Marker derivation ─────────────────── */

/**
 * Walk a transcript timeline and derive AFK markers from transitions.
 *
 *  - `afk_start` is emitted when `afkSummaryId` changes from null/other → X.
 *  - `afk_end`   is emitted when `afkSummaryId` changes from X → null/different.
 *
 * Live mode rule (per spec): do NOT auto-insert a final `afk_end` while AFK is
 * still active at the end of the list. Saved/history mode: closing an open
 * segment at end-of-list is acceptable.
 */
export function deriveAfkTimeline(
  entries: TranscriptEntry[],
  options: {
    /** Currently active id while live; null otherwise. Saved/history: pass null. */
    liveActiveAfkId?: string | null;
    /** Saved/history mode closes any still-open final segment. */
    isLive?: boolean;
    /** Optional moments map to attach metadata to `afk_end` markers. */
    moments?: AfkMoment[];
  } = {}
): AfkTimelineItem[] {
  const { liveActiveAfkId = null, isLive = false, moments = [] } = options;
  const momentById = new Map<string, AfkMoment>();
  for (const m of moments) {
    if (m.afkSummaryId) momentById.set(m.afkSummaryId, m);
  }

  const out: AfkTimelineItem[] = [];
  let currentId: string | null = null;
  let currentStartedAt: string | undefined;

  const openSegment = (id: string, startedAt?: string) => {
    out.push({
      kind: 'afk_start',
      afkSummaryId: id,
      ...(startedAt ? { startedAt } : {}),
    });
  };
  const closeSegment = (id: string, endedAt?: string) => {
    out.push({
      kind: 'afk_end',
      afkSummaryId: id,
      ...(endedAt ? { endedAt } : {}),
      ...(momentById.has(id) ? { moment: momentById.get(id) } : {}),
    });
  };

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const entryId = e.afk && e.afkSummaryId ? e.afkSummaryId : null;
    if (entryId !== currentId) {
      if (currentId) {
        // Use this entry's timestamp as the implied close time.
        closeSegment(currentId, e.timestamp);
      }
      if (entryId) {
        const startedAt = momentById.get(entryId)?.startedAt ?? e.timestamp;
        openSegment(entryId, startedAt);
        currentStartedAt = startedAt;
      } else {
        currentStartedAt = undefined;
      }
      currentId = entryId;
    }
    out.push({ kind: 'speech', entry: e, sourceIndex: i });
  }

  if (currentId) {
    const isStillLive = isLive && liveActiveAfkId === currentId;
    if (!isStillLive) {
      const endedAt = momentById.get(currentId)?.endedAt;
      closeSegment(currentId, endedAt);
    }
  }
  // Suppress unused-variable warning for currentStartedAt; reserved for future use.
  void currentStartedAt;
  return out;
}

/* ─────────────────── Backend payload helpers ─────────────────── */

/**
 * Convert a `TranscriptEntry` to the wire payload shape (saved-meetings / finalize).
 * Always emits both `transcript` (preferred) and `text` (legacy mirror).
 */
export function transcriptEntryToPayload(e: TranscriptEntry): Record<string, unknown> {
  const text = (e.transcript ?? e.text ?? '').trim();
  const out: Record<string, unknown> = {
    transcript: text,
    text,
    timestamp: e.timestamp,
  };
  if (e.speaker !== undefined) out.speaker = e.speaker;
  if (e.afk) {
    out.afk = true;
    if (e.afkSummaryId) out.afkSummaryId = e.afkSummaryId;
  }
  return out;
}

export function afkMomentToPayload(m: AfkMoment): Record<string, unknown> {
  const out: Record<string, unknown> = {
    afkSummaryId: m.afkSummaryId,
  };
  if (m.startedAt) out.startedAt = m.startedAt;
  if (m.endedAt) out.endedAt = m.endedAt;
  if (m.durationSeconds != null) out.durationSeconds = m.durationSeconds;
  if (m.summary !== undefined) out.summary = m.summary;
  return out;
}
