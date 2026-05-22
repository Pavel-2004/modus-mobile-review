/**
 * Desktop parity: normalize BCP-47-ish codes for comparison (primary subtag only).
 */
export function normalizeLanguageCode(raw: string | null | undefined): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  const primary = s.replace(/_/g, '-').split('-')[0] ?? '';
  return primary.toLowerCase();
}

/** Desktop parity: UI locale narrowed to `en` | `es` | `fr` for `Intl.DisplayNames`. */
function resolveIntlLocaleForDisplayNames(uiLangRaw: string): string {
  const base = normalizeLanguageCode(uiLangRaw);
  if (base === 'es') return 'es';
  if (base === 'fr') return 'fr';
  return 'en';
}

/**
 * Desktop `capitalizeLanguageDisplayName`: first character uppercased, rest lowercased, locale-aware.
 */
export function capitalizeLanguageDisplayName(raw: string, localeHint: string): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  const loc = String(localeHint ?? '').replace(/_/g, '-') || 'en';
  try {
    return s.charAt(0).toLocaleUpperCase(loc) + s.slice(1).toLocaleLowerCase(loc);
  } catch {
    const c = s.charAt(0).toUpperCase();
    return c + s.slice(1).toLowerCase();
  }
}

/**
 * Hermes often exposes `Intl` without `Intl.DisplayNames`; mirror desktop labels for UI `en` | `es` | `fr`.
 */
const LANGUAGE_DISPLAY_NAME_FALLBACK: Record<string, Record<string, string>> = {
  en: {
    en: 'english',
    es: 'spanish',
    fr: 'french',
    de: 'german',
    it: 'italian',
    pt: 'portuguese',
    nl: 'dutch',
    ja: 'japanese',
    zh: 'chinese',
    ko: 'korean',
    ru: 'russian',
    ar: 'arabic',
    hi: 'hindi',
    pl: 'polish',
    tr: 'turkish',
    sv: 'swedish',
    da: 'danish',
    fi: 'finnish',
    no: 'norwegian',
    nb: 'norwegian',
    nn: 'norwegian',
    ca: 'catalan',
    eu: 'basque',
    gl: 'galician',
    uk: 'ukrainian',
    vi: 'vietnamese',
    id: 'indonesian',
    th: 'thai',
    he: 'hebrew',
    iw: 'hebrew',
    el: 'greek',
    ro: 'romanian',
    hu: 'hungarian',
    cs: 'czech',
    sk: 'slovak',
    bg: 'bulgarian',
    hr: 'croatian',
    sr: 'serbian',
    bs: 'bosnian',
    sl: 'slovenian',
    et: 'estonian',
    lv: 'latvian',
    lt: 'lithuanian',
    fa: 'persian',
    ur: 'urdu',
    bn: 'bengali',
    ms: 'malay',
    sw: 'swahili',
    af: 'afrikaans',
    is: 'icelandic',
    ga: 'irish',
    cy: 'welsh',
    sq: 'albanian',
    mk: 'macedonian',
  },
  es: {
    en: 'inglés',
    es: 'español',
    fr: 'francés',
    de: 'alemán',
    it: 'italiano',
    pt: 'portugués',
    nl: 'neerlandés',
    ja: 'japonés',
    zh: 'chino',
    ko: 'coreano',
    ru: 'ruso',
    ar: 'árabe',
    hi: 'hindi',
    pl: 'polaco',
    tr: 'turco',
    sv: 'sueco',
    da: 'danés',
    fi: 'finés',
    no: 'noruego',
    nb: 'noruego',
    nn: 'noruego',
    ca: 'catalán',
    eu: 'euskera',
    gl: 'gallego',
    uk: 'ucraniano',
    vi: 'vietnamita',
    id: 'indonesio',
    th: 'tailandés',
    he: 'hebreo',
    iw: 'hebreo',
    el: 'griego',
    ro: 'rumano',
    hu: 'húngaro',
    cs: 'checo',
    sk: 'eslovaco',
    bg: 'búlgaro',
    hr: 'croata',
    sr: 'serbio',
    bs: 'bosnio',
    sl: 'esloveno',
    et: 'estonio',
    lv: 'letón',
    lt: 'lituano',
    fa: 'persa',
    ur: 'urdu',
    bn: 'bengalí',
    ms: 'malayo',
    sw: 'suajili',
    af: 'afrikáans',
    is: 'islandés',
    ga: 'irlandés',
    cy: 'galés',
    sq: 'albanés',
    mk: 'macedonio',
  },
  fr: {
    en: 'anglais',
    es: 'espagnol',
    fr: 'français',
    de: 'allemand',
    it: 'italien',
    pt: 'portugais',
    nl: 'néerlandais',
    ja: 'japonais',
    zh: 'chinois',
    ko: 'coréen',
    ru: 'russe',
    ar: 'arabe',
    hi: 'hindi',
    pl: 'polonais',
    tr: 'turc',
    sv: 'suédois',
    da: 'danois',
    fi: 'finnois',
    no: 'norvégien',
    nb: 'norvégien',
    nn: 'norvégien',
    ca: 'catalan',
    eu: 'basque',
    gl: 'galicien',
    uk: 'ukrainien',
    vi: 'vietnamien',
    id: 'indonésien',
    th: 'thaï',
    he: 'hébreu',
    iw: 'hébreu',
    el: 'grec',
    ro: 'roumain',
    hu: 'hongrois',
    cs: 'tchèque',
    sk: 'slovaque',
    bg: 'bulgare',
    hr: 'croate',
    sr: 'serbe',
    bs: 'bosniaque',
    sl: 'slovène',
    et: 'estonien',
    lv: 'letton',
    lt: 'lituanien',
    fa: 'persan',
    ur: 'ourdou',
    bn: 'bengali',
    ms: 'malais',
    sw: 'swahili',
    af: 'afrikaans',
    is: 'islandais',
    ga: 'irlandais',
    cy: 'gallois',
    sq: 'albanais',
    mk: 'macédonien',
  },
};

function languageDisplayNameFromIntl(base: string, loc: string): string | null {
  try {
    if (typeof Intl === 'undefined' || typeof Intl.DisplayNames !== 'function') return null;
    const dn = new Intl.DisplayNames([loc, 'en', 'es', 'fr'], { type: 'language' });
    const resolved = dn.of(base);
    if (resolved == null || !String(resolved).trim()) return null;
    const named = String(resolved).trim();
    if (named.toLowerCase() === base.toLowerCase()) return null;
    return capitalizeLanguageDisplayName(named, loc);
  } catch {
    return null;
  }
}

function languageDisplayNameFromFallbackTable(base: string, loc: string): string | null {
  const word = LANGUAGE_DISPLAY_NAME_FALLBACK[loc]?.[base];
  if (!word) return null;
  return capitalizeLanguageDisplayName(word, loc);
}

/**
 * Desktop `languageMenuLabel`: prefer `Intl.DisplayNames`; on Hermes without DisplayNames use localized fallback table.
 */
export function languageDisplayNameForMenuTag(languageTag: string, uiLangRaw: string): string {
  const tag = String(languageTag ?? '').trim();
  if (!tag || tag === 'canonical') return '';
  const base = normalizeLanguageCode(tag);
  if (!base) return tag;
  const loc = resolveIntlLocaleForDisplayNames(uiLangRaw);

  const intlOut = languageDisplayNameFromIntl(base, loc);
  if (intlOut) return intlOut;

  const tableOut = languageDisplayNameFromFallbackTable(base, loc);
  if (tableOut) return tableOut;

  return capitalizeLanguageDisplayName(base, loc);
}

/** Translation row: localized name plus the API tag in parentheses, e.g. `English (en)`. */
export function summaryTranslationDropdownLabel(languageTag: string, localeForDisplayNames: string): string {
  const tag = String(languageTag ?? '').trim();
  if (!tag) return '';
  const name = languageDisplayNameForMenuTag(tag, localeForDisplayNames);
  return `${name} (${tag})`;
}

/** Original row: heading plus canonical source code in parentheses, e.g. `Original (fr)`. */
export function summaryOriginalDropdownLabel(originalHeading: string, canonicalLanguageBase: string): string {
  const heading = String(originalHeading ?? '').trim();
  const base = normalizeLanguageCode(canonicalLanguageBase);
  if (!heading) return base ? `(${base})` : '';
  if (!base) return heading;
  return `${heading} (${base})`;
}

function firstNonEmptyString(...vals: Array<unknown>): string {
  for (const v of vals) {
    if (v == null) continue;
    const t = String(v).trim();
    if (t) return t;
  }
  return '';
}

function languageFromTranscriptEntry(entry: unknown): string {
  if (!entry || typeof entry !== 'object') return '';
  const o = entry as Record<string, unknown>;
  return firstNonEmptyString(
    o.detectedLanguageCode,
    o.detected_language,
    o.languageCode,
    o.language
  );
}

/**
 * Desktop `dominantDetectedLanguageFromEntries`: pick the most frequent detected language among entries
 * (ties broken by first occurrence in the array).
 */
export function dominantDetectedLanguageFromEntries(entries: unknown): string {
  if (!Array.isArray(entries) || entries.length === 0) return '';
  const counts = new Map<string, { raw: string; count: number; order: number }>();
  let seq = 0;
  for (const entry of entries) {
    const raw = languageFromTranscriptEntry(entry);
    if (!raw) continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = normalizeLanguageCode(trimmed);
    if (!key) continue;
    const existing = counts.get(key);
    if (!existing) {
      counts.set(key, { raw: trimmed, count: 1, order: seq++ });
    } else {
      existing.count += 1;
    }
  }
  let best: { raw: string; count: number; order: number } | null = null;
  for (const v of counts.values()) {
    if (
      !best ||
      v.count > best.count ||
      (v.count === best.count && v.order < best.order)
    ) {
      best = v;
    }
  }
  return best?.raw ?? '';
}

function transcriptLanguageFromSingleSummaryLayer(layer: Record<string, unknown>): string {
  let x = dominantDetectedLanguageFromEntries(layer.transcriptEntries);
  if (x) return x;
  x = dominantDetectedLanguageFromEntries(layer.transcript_entries);
  if (x) return x;
  x = dominantDetectedLanguageFromEntries(layer.afkTranscriptEntries ?? layer.afk_transcript_entries);
  if (x) return x;

  const direct = firstNonEmptyString(layer.transcriptDetectedLanguageCode, layer.detectedLanguageCode);
  if (direct) return direct;

  const entries = layer.transcriptEntries ?? layer.transcript_entries;
  if (Array.isArray(entries) && entries.length > 0) {
    const first = entries[0];
    if (first && typeof first === 'object') {
      const o = first as Record<string, unknown>;
      const code = firstNonEmptyString(
        o.detectedLanguageCode,
        o.detected_language,
        o.languageCode,
        o.language
      );
      if (code) return code.trim();
    }
  }

  x = pickFirstDetectedLanguageFromTranscriptsArray(layer.transcripts) || '';
  if (x) return x;
  x = pickFirstDetectedLanguageFromTranscriptsArray(layer.finalTranscripts) || '';
  if (x) return x;
  return pickFirstDetectedLanguageFromTranscriptsArray(layer.transcript) || '';
}

/**
 * Desktop `MeetingSummaryWindow`: transcript language only from segment rows / AFK rows / direct codes /
 * first `transcriptEntries` item — no generic `transcripts` / `finalTranscripts` / `transcript` array scan.
 */
function meetingSummaryWindowSingleLayer(layer: Record<string, unknown>): string {
  let x = dominantDetectedLanguageFromEntries(layer.transcriptEntries);
  if (x) return x;
  x = dominantDetectedLanguageFromEntries(layer.transcript_entries);
  if (x) return x;
  x = dominantDetectedLanguageFromEntries(layer.afkTranscriptEntries ?? layer.afk_transcript_entries);
  if (x) return x;

  const direct = firstNonEmptyString(layer.transcriptDetectedLanguageCode, layer.detectedLanguageCode);
  if (direct) return direct;

  const entries = layer.transcriptEntries ?? layer.transcript_entries;
  if (Array.isArray(entries) && entries.length > 0) {
    const first = entries[0];
    if (first && typeof first === 'object') {
      const o = first as Record<string, unknown>;
      const code = firstNonEmptyString(
        o.detectedLanguageCode,
        o.detected_language,
        o.languageCode,
        o.language
      );
      if (code) return code.trim();
    }
  }
  return '';
}

export function transcriptLanguageCodeMeetingSummaryWindow(summaryData: unknown): string {
  if (!summaryData || typeof summaryData !== 'object') return '';
  const sd = summaryData as Record<string, unknown>;
  let out = meetingSummaryWindowSingleLayer(sd);
  if (out) return out;
  const nested =
    sd.summary && typeof sd.summary === 'object' ? (sd.summary as Record<string, unknown>) : null;
  if (nested) {
    out = meetingSummaryWindowSingleLayer(nested);
    if (out) return out;
  }
  return '';
}

function pastMeetingLayerSegmentLanguage(layer: Record<string, unknown>): string {
  let x = dominantDetectedLanguageFromEntries(layer.transcriptEntries);
  if (x) return x;
  x = dominantDetectedLanguageFromEntries(layer.transcript_entries);
  if (x) return x;
  x = pickFirstDetectedLanguageFromTranscriptsArray(layer.transcripts);
  if (x) return x;
  x = pickFirstDetectedLanguageFromTranscriptsArray(layer.finalTranscripts);
  if (x) return x;
  x = pickFirstDetectedLanguageFromTranscriptsArray(layer.transcript);
  if (x) return x;
  return '';
}

function firstTranscriptEntryLanguage(layer: Record<string, unknown> | null): string {
  if (!layer) return '';
  const entries = layer.transcriptEntries ?? layer.transcript_entries;
  if (!Array.isArray(entries) || entries.length === 0) return '';
  const first = entries[0];
  if (!first || typeof first !== 'object') return '';
  const o = first as Record<string, unknown>;
  return firstNonEmptyString(
    o.detectedLanguageCode,
    o.detected_language,
    o.languageCode,
    o.language
  ).trim();
}

/**
 * Desktop `PastMeetingsWindow`: root + nested `summary` (+ optional `data`), AFK, direct codes,
 * first segment, `language`/`locale`, then optional id→language map (AsyncStorage parity).
 */
export function transcriptLanguageCodePastMeetingDetail(detail: unknown, storedLanguageForMeetingId?: string): string {
  if (!detail || typeof detail !== 'object') {
    return String(storedLanguageForMeetingId ?? '').trim();
  }
  const root = detail as Record<string, unknown>;
  const summary =
    root.summary && typeof root.summary === 'object' ? (root.summary as Record<string, unknown>) : null;
  const dataLayer =
    root.data && typeof root.data === 'object' ? (root.data as Record<string, unknown>) : null;

  let out = pastMeetingLayerSegmentLanguage(root);
  if (out) return out;

  if (summary) {
    out = pastMeetingLayerSegmentLanguage(summary);
    if (out) return out;
    out = dominantDetectedLanguageFromEntries(summary.afk_transcript_entries ?? summary.afkTranscriptEntries);
    if (out) return out;
  }

  if (dataLayer) {
    out = pastMeetingLayerSegmentLanguage(dataLayer);
    if (out) return out;
  }

  out = dominantDetectedLanguageFromEntries(root.afkTranscriptEntries ?? root.afk_transcript_entries);
  if (out) return out;

  out = firstNonEmptyString(root.transcriptDetectedLanguageCode, root.detectedLanguageCode);
  if (out) return out;
  if (summary) {
    out = firstNonEmptyString(summary.transcriptDetectedLanguageCode, summary.detectedLanguageCode);
    if (out) return out;
  }

  out = firstTranscriptEntryLanguage(root) || firstTranscriptEntryLanguage(summary) || firstTranscriptEntryLanguage(dataLayer);
  if (out) return out;

  out = firstNonEmptyString(root.language, root.locale);
  if (out) return out;
  if (summary) {
    out = firstNonEmptyString(summary.language, summary.locale);
    if (out) return out;
  }

  const stored = String(storedLanguageForMeetingId ?? '').trim();
  return stored;
}

const PAST_MEETING_MIN_TRANSCRIPTION_CHARS = 24;

/** Past-meeting translate affordance when transcript language is unknown (desktop parity). */
export function pastMeetingHasTranslatableSource(detail: unknown, mappedTranscriptSegmentCount: number): boolean {
  if (mappedTranscriptSegmentCount > 0) return true;

  const root = detail && typeof detail === 'object' ? (detail as Record<string, unknown>) : null;
  const summary =
    root?.summary && typeof root.summary === 'object' ? (root.summary as Record<string, unknown>) : null;

  const anyNonEmptyArray = (...vals: unknown[]) =>
    vals.some((a) => Array.isArray(a) && a.length > 0);

  if (
    anyNonEmptyArray(
      root?.transcriptEntries,
      root?.transcript_entries,
      root?.transcripts,
      root?.finalTranscripts,
      root?.transcript,
      summary?.transcriptEntries,
      summary?.transcript_entries,
      summary?.transcripts,
      summary?.finalTranscripts,
      summary?.transcript
    )
  ) {
    return true;
  }

  const text = String(root?.transcription ?? '').trim();
  return text.length >= PAST_MEETING_MIN_TRANSCRIPTION_CHARS;
}

/** Stable list of `languageCode`-like values present on `summaryTranslations` (deduped). */
export function listSummaryTranslationLanguageCodes(doc: unknown): string[] {
  const root = doc && typeof doc === 'object' ? (doc as Record<string, unknown>) : null;
  if (!root) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const arr of collectSummaryTranslationArrays(root)) {
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      const code = firstNonEmptyString(o.languageCode, o.language, o.locale, o.lang);
      if (!code || seen.has(code)) continue;
      seen.add(code);
      out.push(code);
    }
  }
  return out;
}

/** Every row from `summaryTranslations` across root + nested `summary` (may include duplicates across layers). */
export function collectAllSummaryTranslationEntries(doc: unknown): unknown[] {
  const root = doc && typeof doc === 'object' ? (doc as Record<string, unknown>) : null;
  if (!root) return [];
  const out: unknown[] = [];
  for (const arr of collectSummaryTranslationArrays(root)) {
    if (!Array.isArray(arr)) continue;
    for (const item of arr) {
      out.push(item);
    }
  }
  return out;
}

export function collectSummaryTranslationArrays(root: Record<string, unknown>): unknown[][] {
  const out: unknown[][] = [];
  const pushIfArr = (v: unknown) => {
    if (Array.isArray(v)) out.push(v);
  };
  pushIfArr(root.summaryTranslations);
  pushIfArr(root.summary_translations);
  const summ =
    root.summary && typeof root.summary === 'object' ? (root.summary as Record<string, unknown>) : null;
  if (summ) {
    pushIfArr(summ.summaryTranslations);
    pushIfArr(summ.summary_translations);
  }
  return out;
}

export function collectModusNotesTranslationArrays(root: Record<string, unknown>): unknown[][] {
  const out: unknown[][] = [];
  const pushIfArr = (v: unknown) => {
    if (Array.isArray(v)) out.push(v);
  };
  pushIfArr(root.modusNotesTranslations);
  pushIfArr(root.modus_notes_translations);
  const summ =
    root.summary && typeof root.summary === 'object' ? (root.summary as Record<string, unknown>) : null;
  if (summ) {
    pushIfArr(summ.modusNotesTranslations);
    pushIfArr(summ.modus_notes_translations);
  }
  return out;
}

/**
 * Canonical primary language of the stored summary body (transcript detection + fallbacks).
 * Desktop parity: compare translation rows using `normalizeLanguageCode` (primary subtag).
 */
export function canonicalSummarySourceLanguageBase(doc: unknown): string {
  if (!doc || typeof doc !== 'object') return '';
  const fromData = transcriptLanguageCodeFromSummaryData(doc);
  if (fromData) return normalizeLanguageCode(fromData);
  const fromWin = transcriptLanguageCodeMeetingSummaryWindow(doc);
  if (fromWin) return normalizeLanguageCode(fromWin);
  const fromExtract = extractTranscriptDetectedLanguageFromDocument(doc);
  if (fromExtract) return normalizeLanguageCode(fromExtract);
  const d = doc as Record<string, unknown>;
  const summ = d.summary && typeof d.summary === 'object' ? (d.summary as Record<string, unknown>) : null;
  const loc = firstNonEmptyString(d.language, d.locale, summ?.language, summ?.locale);
  return normalizeLanguageCode(loc);
}

/** ISO-ish timestamp from a `summaryTranslations` row when present. */
export function summaryTranslationEntryTimestampIso(entry: unknown): string | null {
  if (!entry || typeof entry !== 'object') return null;
  const o = entry as Record<string, unknown>;
  const raw = firstNonEmptyString(
    o.updatedAt,
    o.updated_at,
    o.createdAt,
    o.created_at,
    o.translatedAt,
    o.generated_at,
    o.completedAt,
    o.completed_at
  );
  return raw.trim() ? raw.trim() : null;
}

export function formatSummaryTranslationMenuTimestamp(
  isoRaw: string | null | undefined,
  localeTag: string
): string | undefined {
  const s = String(isoRaw ?? '').trim();
  if (!s) return undefined;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return undefined;
  try {
    return d.toLocaleString(String(localeTag ?? '').replace(/_/g, '-') || 'en', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return undefined;
  }
}

/**
 * Desktop `filterRedundantSummaryTranslations`: remove rows matching canonical base; dedupe by language base.
 */
export function filterRedundantSummaryTranslations(entries: unknown[], canonicalLanguageBase: string): unknown[] {
  const canon = normalizeLanguageCode(canonicalLanguageBase);
  const seenBases = new Set<string>();
  const out: unknown[] = [];
  for (const item of entries) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const codeRaw = firstNonEmptyString(o.languageCode, o.language, o.locale, o.lang);
    const base = normalizeLanguageCode(codeRaw);
    if (!base) continue;
    if (canon && base === canon) continue;
    if (seenBases.has(base)) continue;
    seenBases.add(base);
    out.push(item);
  }
  return out;
}

/** Language codes for globe menu only (non-redundant + base-deduped). */
export function listSummaryTranslationLanguageCodesForMenu(doc: unknown): string[] {
  const canonicalBase = canonicalSummarySourceLanguageBase(doc);
  const all = collectAllSummaryTranslationEntries(doc);
  const filtered = filterRedundantSummaryTranslations(all, canonicalBase);
  const out: string[] = [];
  const seenBases = new Set<string>();
  for (const item of filtered) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const codeRaw = firstNonEmptyString(o.languageCode, o.language, o.locale, o.lang);
    const trimmed = codeRaw.trim();
    if (!trimmed) continue;
    const base = normalizeLanguageCode(trimmed);
    if (!base || seenBases.has(base)) continue;
    seenBases.add(base);
    out.push(trimmed);
  }
  return out;
}

/** Resolve a translation snapshot from the full API list (menu may hide redundant rows). */
export function findSummaryTranslationEntryForLanguageFull(doc: unknown, langRaw: string): Record<string, unknown> | null {
  const all = collectAllSummaryTranslationEntries(doc);
  return findTranslationEntryByLanguage(all, langRaw);
}

/**
 * Desktop parity: exact `languageCode` match first, then same normalized base (`normalizeLanguageCode`).
 */
export function findTranslationEntryByLanguage(
  translations: unknown,
  uiLangRaw: string
): Record<string, unknown> | null {
  if (!Array.isArray(translations)) return null;
  const uiTrim = String(uiLangRaw ?? '').trim();
  const normUser = normalizeLanguageCode(uiLangRaw);
  if (!uiTrim && !normUser) return null;

  if (uiTrim) {
    const uiLower = uiTrim.toLowerCase();
    for (const item of translations) {
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      const codeRaw = firstNonEmptyString(o.languageCode, o.language, o.locale, o.lang);
      if (codeRaw && codeRaw.trim().toLowerCase() === uiLower) return o;
    }
  }
  if (!normUser) return null;
  for (const item of translations) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const codeRaw = firstNonEmptyString(o.languageCode, o.language, o.locale, o.lang);
    if (normalizeLanguageCode(codeRaw) === normUser) return o;
  }
  return null;
}

export function findSummaryTranslationEntryForUiLanguage(doc: unknown, uiLangRaw: string): Record<string, unknown> | null {
  const canonicalBase = canonicalSummarySourceLanguageBase(doc);
  const all = collectAllSummaryTranslationEntries(doc);
  const filtered = filterRedundantSummaryTranslations(all, canonicalBase);
  return findTranslationEntryByLanguage(filtered, uiLangRaw);
}

export function findModusNotesTranslationEntryForUiLanguage(
  doc: unknown,
  uiLangRaw: string
): Record<string, unknown> | null {
  const root = doc && typeof doc === 'object' ? (doc as Record<string, unknown>) : null;
  if (!root) return null;
  for (const arr of collectModusNotesTranslationArrays(root)) {
    const hit = findTranslationEntryByLanguage(arr, uiLangRaw);
    if (hit) return hit;
  }
  return null;
}

/** Shallow merge: translated snapshot fields overlay canonical summary (desktop `normalizeTranslatedSummarySnapshot`). */
export function mergeTranslatedSummarySnapshot(
  canonical: Record<string, unknown>,
  translatedPartial: Record<string, unknown>
): Record<string, unknown> {
  return { ...canonical, ...translatedPartial };
}

export function getTranslatedSummaryPartialFromTranslationEntry(entry: Record<string, unknown>): Record<string, unknown> | null {
  const s = entry.summary;
  if (s && typeof s === 'object' && !Array.isArray(s)) return s as Record<string, unknown>;
  return null;
}

/** Prefer translated summary snapshot for UI language when present on `doc` (GET detail / local state). */
export function buildDisplaySummaryFromTranslations(
  canonicalSummary: unknown,
  doc: unknown,
  uiLangRaw: string
): unknown {
  if (!canonicalSummary || typeof canonicalSummary !== 'object') return canonicalSummary;
  const entry = findSummaryTranslationEntryForLanguageFull(doc, uiLangRaw);
  const partial =
    entry && typeof entry === 'object'
      ? getTranslatedSummaryPartialFromTranslationEntry(entry as Record<string, unknown>)
      : null;
  if (partial && typeof partial === 'object') {
    return mergeTranslatedSummarySnapshot(canonicalSummary as Record<string, unknown>, partial);
  }
  return canonicalSummary;
}

/** Desktop parity: hide translate when server already has a translation for the user's UI language. */
export function meetingSummaryHasTranslationForUiLanguage(doc: unknown, uiLangRaw: string): boolean {
  if (!String(uiLangRaw ?? '').trim()) return false;
  return findSummaryTranslationEntryForUiLanguage(doc, uiLangRaw) != null;
}

/**
 * Desktop `MeetingSummaryWindow` transcriptLanguageCode useMemo: same precedence on one object,
 * then repeats on nested `summary` when present (mobile `generatedSummary` / GET detail shape).
 */
export function transcriptLanguageCodeFromSummaryData(summaryData: unknown): string {
  if (!summaryData || typeof summaryData !== 'object') return '';
  const sd = summaryData as Record<string, unknown>;
  let out = transcriptLanguageFromSingleSummaryLayer(sd);
  if (out) return out;
  const nested =
    sd.summary && typeof sd.summary === 'object' ? (sd.summary as Record<string, unknown>) : null;
  if (nested) {
    out = transcriptLanguageFromSingleSummaryLayer(nested);
    if (out) return out;
  }
  return '';
}

/** First non-empty detected-language field on any segment (desktop store / GET detail). */
export function pickFirstDetectedLanguageFromTranscriptsArray(arr: unknown): string {
  if (!Array.isArray(arr)) return '';
  for (const item of arr) {
    const lang = languageFromTranscriptEntry(item);
    if (lang) return lang;
  }
  return '';
}

/**
 * Reads transcript language from a past-meeting / summary document (root and nested `summary`).
 * Matches desktop field precedence where possible.
 */
export function extractTranscriptDetectedLanguageFromDocument(doc: unknown): string {
  if (!doc || typeof doc !== 'object') return '';
  const root = doc as Record<string, unknown>;
  const dataLayer =
    root.data && typeof root.data === 'object' ? (root.data as Record<string, unknown>) : null;
  const summary =
    root.summary && typeof root.summary === 'object' ? (root.summary as Record<string, unknown>) : null;

  const layers = [root, dataLayer, summary].filter(Boolean) as Record<string, unknown>[];

  for (const layer of layers) {
    const direct = firstNonEmptyString(layer.transcriptDetectedLanguageCode, layer.detectedLanguageCode);
    if (direct) return direct;
  }

  const arrayKeys = ['transcriptEntries', 'transcript_entries', 'transcripts', 'finalTranscripts'] as const;
  for (const layer of layers) {
    for (const key of arrayKeys) {
      const lang = pickFirstDetectedLanguageFromTranscriptsArray(layer[key]);
      if (lang) return lang;
    }
  }

  const afkLang = pickFirstDetectedLanguageFromTranscriptsArray(
    root.afkTranscriptEntries ?? root.afk_transcript_entries
  );
  if (afkLang) return afkLang;

  if (Array.isArray(root.transcript) && root.transcript.length > 0) {
    const lang = pickFirstDetectedLanguageFromTranscriptsArray(root.transcript);
    if (lang) return lang;
  }

  return '';
}

/**
 * If the API omits top-level `transcriptDetectedLanguageCode` but `transcripts` has segment codes,
 * copy the inferred code to the root so UI logic has a stable field (desktop SaveMeetingWindow parity).
 */
export function ensureTranscriptDetectedLanguageOnMeetingDoc<T extends Record<string, unknown>>(doc: T): T {
  const existing = firstNonEmptyString(doc.transcriptDetectedLanguageCode, doc.detectedLanguageCode);
  if (existing) return doc;
  const inferred =
    transcriptLanguageCodeFromSummaryData(doc) || extractTranscriptDetectedLanguageFromDocument(doc);
  if (!inferred) return doc;
  return { ...doc, transcriptDetectedLanguageCode: inferred };
}
