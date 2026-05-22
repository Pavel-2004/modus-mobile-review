import {
  extractSavedMeetingIdFromResponse,
  explanationsToPersistentRows,
  meetingApi,
  normalizeFormattedPromptNotesHistory,
  PastMeetingListItem,
  splitPersistedExplanationMainAndTakeaways,
  type FormattedPromptNoteEntry,
  type MeetingNotesImageTranscriptItem,
} from '@/api/meetingApi';
import { AskAIPanel } from '@/components/AskAIPanel';
import { EnhanceNotesPromptSheet } from '@/components/EnhanceNotesPromptSheet';
import { MeetingSummaryTranslationPicker } from '@/components/MeetingSummaryTranslationPicker';
import { ModusAINotesSection } from '@/components/ModusAINotesSection';
import { NotesMarkdownWebPreview } from '@/components/NotesMarkdownWebPreview';
import { NotesEditorModal } from '@/components/NotesEditorModal';
import { ShareMeetingSheet } from '@/components/ShareMeetingSheet';
import { TranscriptionReadOnlyBlocks } from '@/components/TranscriptionReadOnlyBlocks';
import { showAppAlert } from '@/components/ui/AppAlert';
import { AppText } from '@/components/ui/AppText';
import { useAuthContext } from '@/contexts/AuthContext';
import { useMeeting } from '@/contexts/MeetingContext';
import { useSettings } from '@/contexts/SettingsContext';
import { useDateLocaleTag } from '@/hooks/useDateLocaleTag';
import { useTranslation } from '@/hooks/useTranslation';
import { useUserUiLanguageCode } from '@/hooks/useUserUiLanguageCode';
import { endActiveSessionIfSameDraftId } from '@/services/draftSessionBridge';
import {
  buildCombinedNotesDisplay,
  extractPastMeetingNotesFields,
  filterNonEmptySavedSuggestionRows,
  getTranscriptionForDisplay,
  getUserNotesForDisplay,
  normalizeApiMeetingNotesImageTranscripts,
  normalizeMeetingNotesImageTranscripts,
  resolveNotesAndImageTranscriptsForSave,
  splitMeetingNotesForRecapDisplay,
} from '@/utils/savedMeetingSuggestions';
import {
  buildDisplaySummaryFromTranslations,
  canonicalSummarySourceLanguageBase,
  ensureTranscriptDetectedLanguageOnMeetingDoc,
  findModusNotesTranslationEntryForUiLanguage,
  findSummaryTranslationEntryForLanguageFull,
  findSummaryTranslationEntryForUiLanguage,
  formatSummaryTranslationMenuTimestamp,
  languageDisplayNameForMenuTag,
  listSummaryTranslationLanguageCodesForMenu,
  meetingSummaryHasTranslationForUiLanguage,
  normalizeLanguageCode,
  pastMeetingHasTranslatableSource,
  summaryTranslationEntryTimestampIso,
  transcriptLanguageCodePastMeetingDetail,
} from '@/utils/meetingSummaryTranslateLanguage';
import {
  getMeetingSummaryTranslatedToForMeeting,
  getPastMeetingSummaryStoredLangForFormatNotes,
  setMeetingSummaryTranslatedToForMeeting,
  setPastMeetingSummaryDisplayLangForMeeting,
} from '@/utils/meetingSummaryTranslationPrefsStorage';
import {
  getStoredTranscriptLanguageForMeeting,
  setStoredTranscriptLanguageForMeeting,
} from '@/utils/meetingTranscriptLanguageStorage';
import {
  deriveAfkTimeline,
  extractMeetingAfkData,
  type AfkMoment,
  type AfkTimelineItem,
  type TranscriptEntry,
} from '@/utils/afkMeeting';
import { speakerDisplayLabel } from '@/utils/speakerDisplayLabel';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AudioLinesIcon, CalendarDaysIcon, Sparkles } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

function pickFirstApiString(source: Record<string, unknown>, keys: string[]): string | null {
  for (const k of keys) {
    const v = source[k];
    if (v != null && String(v).trim() !== '') return String(v).trim();
  }
  return null;
}

/** GET past-meeting detail may expose linked draft under several keys or nested `savedMeeting`. */
function pickLinkedDraftIdFromPastDetail(meeting: Record<string, unknown>): string | null {
  const selfId = meeting.id != null ? String(meeting.id).trim() : '';
  const flat = pickFirstApiString(meeting, [
    'linkedSavedMeetingId',
    'linked_saved_meeting_id',
    'linkedSavedDraftId',
    'linked_saved_draft_id',
    'savedMeetingId',
    'saved_meeting_id',
    'sourceSavedMeetingId',
    'originalSavedMeetingId',
    'draftSavedMeetingId',
    'unpromotedSavedMeetingId',
    'liveSavedMeetingId',
    'recordingSavedMeetingId',
  ]);
  if (flat && (!selfId || flat !== selfId)) return flat;
  const sm = meeting.savedMeeting;
  if (sm && typeof sm === 'object') {
    const sid = pickFirstApiString(sm as Record<string, unknown>, ['_id', 'id']);
    if (sid && (!selfId || sid !== selfId)) return sid;
  }
  return null;
}

const SUMMARY_FEATURES_REQUIRED_TITLE = 'Almost there!';
const SUMMARY_FEATURES_REQUIRED_MESSAGE =
  'Continue & Save your meeting and create a summary to unlock this feature.';

// Usa el mismo tipo SavedMeeting de history
interface SavedMeeting {
  id: string;
  name: string;
  date: string;
  context: string;
  contextName?: string;
  transcript: Array<{
    speaker: number;
    text: string;
    confidence: number;
    timestamp: string;
    speakerLabel?: string;
  }>;
  suggestions: Array<{
    id: string;
    title: string;
    summary: string;
    priority: string;
    generated_at: string;
  }>;
  factChecks: Array<{
    id: string;
    timestamp: string;
    data: any;
  }>;
  explains: Array<{
    id: string;
    timestamp: string;
    data: any;
  }>;
  summary?: any;
  formattedAINotes?: string;
  formattedPromptNotesHistory?: FormattedPromptNoteEntry[];
  speakerLabels?: Record<string, string>;
  transcriptionRaw?: string;
  insightsCounts?: any;
  durationSeconds?: number;
  isSavedMeeting?: boolean;
  linkedSavedMeetingId?: string | null;
  promotedToSummaryId?: string | null;
  meetingNotes?: string;
  meetingNotesImages?: string[];
  meetingNotesImageTranscripts?: MeetingNotesImageTranscriptItem[];
}

/** Convert HTML from desktop editor to plain text for display in the notes input. */
function htmlToPlainText(html: string): string {
  if (!html || typeof html !== 'string') return '';
  const trimmed = html.trim();
  if (!trimmed) return '';
  if (!/<\s*[a-z][^>]*>/i.test(trimmed)) return html;
  return trimmed
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
    .replace(/<\/?(?:p|div|li|ul|ol|h[1-6])[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Build PUT body for updateSavedMeeting from the mapped SavedMeeting + current notes (same shape as home tab). */
function buildSavedMeetingUpdatePayloadFromMapped(m: SavedMeeting, meetingNotes: string) {
  return {
    preferredMeetingTitle: m.name,
    transcripts: m.transcript.map((t) => ({
      timestamp: t.timestamp || new Date().toISOString(),
      speaker: t.speaker,
      text: t.text,
    })),
    suggestions: filterNonEmptySavedSuggestionRows(m.suggestions).map((s) => ({
      title: s.title,
      summary: s.summary,
      priority: s.priority || 'medium',
    })),
    factChecks: m.factChecks.flatMap((f) =>
      (f.data?.statements || []).map((st: any) => ({
        statement: st.statement,
        verdict: st.verdict,
        explanation: st.explanation,
        confidence: st.confidence || 'medium',
      }))
    ),
    explanations: m.explains.flatMap((e) =>
      (e.data?.explanations || []).map((ex: any) => ({
        topic: ex.concept || ex.topic,
        explanation: ex.explanation,
        context_relevance: ex.relevance || ex.context_relevance || '',
      }))
    ),
    meetingNotes,
    meetingNotesImages: m.meetingNotesImages || [],
    meetingNotesImageTranscripts: normalizeMeetingNotesImageTranscripts(m.meetingNotesImageTranscripts),
  };
}

export default function MeetingDetailScreen() {
  const { t } = useTranslation();
  const userUiLanguageCode = useUserUiLanguageCode();
  const { uiLanguage } = useSettings();
  const localeTag = useDateLocaleTag();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const meetingId = (params.id ?? params.meetingId) as string;
  const savedParam = Array.isArray(params.saved) ? params.saved[0] : params.saved;
  const isSavedMeetingView = savedParam === '1' || savedParam === 'true';

  const { setActiveMeeting, setIsLoadingMeetingFromHistory, isListening, isPaused } = useMeeting();
  const { user } = useAuthContext();

  const [deletingMeetingId, setDeletingMeetingId] = useState<string | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [selectedMeeting, setSelectedMeeting] = useState<SavedMeeting | null>(null);
  /**
   * Raw API response for the loaded meeting. Kept so we can feed it through
   * `extractMeetingAfkData` (which understands new + legacy AFK fields). The
   * mapped `selectedMeeting` strips most non-display fields so we can't rely
   * on it alone.
   */
  const [selectedMeetingRaw, setSelectedMeetingRaw] = useState<unknown>(null);
  const [recapActiveTab, setRecapActiveTab] = useState<
    'summary' | 'transcript' | 'afk' | 'suggestions' | 'factChecks' | 'explains'
  >('summary');
  /**
   * When set, the AFK tab focuses on this single AFK moment (driven by clicking
   * "View Summary" on a transcript boundary). Cleared by tapping the AFK tab.
   */
  const [focusedAfkSummaryId, setFocusedAfkSummaryId] = useState<string | null>(null);
  const [afkSummaryLoading, setAfkSummaryLoading] = useState<Record<string, boolean>>({});
  const [afkSummaryError, setAfkSummaryError] = useState<Record<string, string>>({});
  const [meetingDetailLoading, setMeetingDetailLoading] = useState(false);
  const [meetingError, setMeetingError] = useState<string | null>(null);
  const [meetingNotesLocal, setMeetingNotesLocal] = useState('');
  const [notesSaveStatus, setNotesSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const lastSavedNotesRef = useRef<string>('');
  const notesDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasUserEditedNotesRef = useRef(false);
  const [hasNotesBeenModified, setHasNotesBeenModified] = useState(false);
  const [isRegeneratingAINotes, setIsRegeneratingAINotes] = useState(false);
  const [isNotesInputFocused, setIsNotesInputFocused] = useState(false);
  const [keyPointsExpanded, setKeyPointsExpanded] = useState(false);
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const [showEnhanceNotesSheet, setShowEnhanceNotesSheet] = useState(false);
  const [notesEditUser, setNotesEditUser] = useState('');
  const [notesEditTranscription, setNotesEditTranscription] = useState('');
  const [pastMeetingSourceDoc, setPastMeetingSourceDoc] = useState<unknown>(null);
  const [storedPastMeetingTranscriptLang, setStoredPastMeetingTranscriptLang] = useState('');
  const [persistedPastMeetingTranslatedToUiLang, setPersistedPastMeetingTranslatedToUiLang] = useState<
    string | null
  >(null);
  /** `'canonical'` = original summary; otherwise BCP-47-ish code from `summaryTranslations`. */
  const [summaryDisplayLang, setSummaryDisplayLang] = useState<string>('canonical');
  const [summaryTranslateApplied, setSummaryTranslateApplied] = useState(false);
  const [isTranslatingSummary, setIsTranslatingSummary] = useState(false);

  const pastSummaryFeaturesReady = !isSavedMeetingView && !!selectedMeeting?.summary;
  const isAnotherMeetingActive = isListening && !isPaused;

  const parseTranscription = useCallback((transcription: string, meetingDate: string): SavedMeeting['transcript'] => {
    if (!transcription) return [];

    const lines = transcription.split('\n').filter(line => line.trim().length > 0);
    const baseDate = meetingDate ? new Date(meetingDate) : new Date();

    return lines.map((line, index) => {
      const match = line.match(/^\[(.*?)\]\s*(.*?):\s*(.*)$/);
      if (match) {
        const [, timePart, speakerLabel, text] = match;
        const timestamp = new Date(baseDate);
        const parsedTime = new Date(`1970-01-01T${timePart}`);
        if (!isNaN(parsedTime.getTime())) {
          timestamp.setHours(parsedTime.getHours(), parsedTime.getMinutes(), parsedTime.getSeconds());
        }
        return {
          speaker: index % 2 === 0 ? 1 : 2,
          text: text,
          confidence: 1,
          timestamp: timestamp.toISOString(),
          speakerLabel: speakerLabel.trim(),
        } as any;
      }

      let displayText = line;
      const speakerOnly = line.match(/^\s*Speaker\s*\d+\s*:\s*(.*)$/i);
      if (speakerOnly?.[1]) {
        displayText = speakerOnly[1].trim();
      }

      return {
        speaker: index % 2 === 0 ? 1 : 2,
        text: displayText,
        confidence: 1,
        timestamp: baseDate.toISOString(),
        speakerLabel: `Speaker ${index % 2 === 0 ? 1 : 2}`,
      } as any;
    });
  }, []);

  const mapApiMeetingToSavedMeeting = useCallback((meeting: any): SavedMeeting => {
    const exNotes = extractPastMeetingNotesFields(meeting);
    const generatedAt = meeting.summary.generated_at || meeting.createdAt;
    const transcript = parseTranscription(meeting.transcription, generatedAt || meeting.createdAt);

    let contextId = '';
    let contextName = '';
    
    if (meeting.contextId) {
      if (typeof meeting.contextId === 'string') {
        contextId = meeting.contextId;
      } else if (typeof meeting.contextId === 'object' && meeting.contextId !== null) {
        contextId = (meeting.contextId as any)._id || '';
        contextName = (meeting.contextId as any).title || (meeting.contextId as any).name || '';
      }
    }

    const mergedExplanationRows = explanationsToPersistentRows(
      (meeting.explanations || []).map((e: any) => ({
        concept: e.topic,
        explanation: e.explanation,
        relevance: e.context_relevance,
      }))
    );

    return {
      id: meeting.id,
      linkedSavedMeetingId: pickLinkedDraftIdFromPastDetail(meeting as Record<string, unknown>),
      name: meeting.summary.title,
      date: generatedAt || meeting.createdAt,
      context: contextId || '',     
      contextName: contextName || '',
      transcript,
      suggestions: meeting.suggestions.map((suggestion: any, index: number) => ({
        id: `${meeting.id}-suggestion-${index}`,
        title: suggestion.title,
        summary: suggestion.summary,
        priority: suggestion.priority || 'medium',
        generated_at: generatedAt || meeting.createdAt,
      })),
      factChecks: meeting.factChecks.map((fact: any, index: number) => ({
        id: `${meeting.id}-fact-${index}`,
        timestamp: generatedAt || meeting.createdAt,
        data: {
          statements: [
            {
              statement: fact.statement,
              verdict: fact.verdict,
              explanation: fact.explanation,
              confidence: fact.confidence,
            },
          ],
        },
      })),
      explains: mergedExplanationRows.map((explanation, index) => ({
        id: `${meeting.id}-explain-${index}`,
        timestamp: generatedAt || meeting.createdAt,
        data: {
          explanations: [
            {
              concept: explanation.topic,
              explanation: explanation.explanation,
              relevance: explanation.context_relevance,
            },
          ],
        },
      })),
      summary: meeting.summary,
      formattedAINotes: meeting.summary?.formattedAINotes ?? meeting.formattedAINotes,
      formattedPromptNotesHistory: normalizeFormattedPromptNotesHistory(
        meeting.formattedPromptNotesHistory ?? meeting.summary?.formattedPromptNotesHistory
      ),
      speakerLabels: meeting.speakerLabels ?? meeting.summary?.speakerLabels,
      transcriptionRaw: meeting.transcription,
      insightsCounts: {
        ...(meeting.insights_counts || {}),
        explanations: mergedExplanationRows.length,
      },
      durationSeconds: meeting.duration_seconds,
      meetingNotes: exNotes.meetingNotes,
      meetingNotesImages: exNotes.meetingNotesImages,
      meetingNotesImageTranscripts: normalizeApiMeetingNotesImageTranscripts(exNotes.transcriptsRaw),
    };
  }, [parseTranscription]);

  const mapSavedMeetingResponseToSavedMeeting = useCallback((savedMeeting: any): SavedMeeting => {
    const createdAt = savedMeeting.createdAt || new Date().toISOString();
    const transcript = parseTranscription(savedMeeting.transcription || '', createdAt);

    const mergedSavedExplanationRows = explanationsToPersistentRows(
      (savedMeeting.explanations || []).map((e: any) => ({
        concept: e.topic,
        explanation: e.explanation,
        relevance: e.context_relevance,
      }))
    );

    return {
      id: savedMeeting.id,
      promotedToSummaryId: pickFirstApiString(savedMeeting as Record<string, unknown>, [
        'promotedToSummaryId',
        'promoted_to_summary_id',
        'pastMeetingId',
        'past_meeting_id',
        'summaryMeetingId',
      ]),
      name: savedMeeting.preferredMeetingTitle || savedMeeting.title || 'Unsaved Meeting',
      date: createdAt,
      context: '',
      contextName: '',
      transcript,
      suggestions: filterNonEmptySavedSuggestionRows(savedMeeting.suggestions).map((suggestion: any, index: number) => ({
        id: `${savedMeeting.id}-suggestion-${index}`,
        title: suggestion.title,
        summary: suggestion.summary,
        priority: suggestion.priority || 'medium',
        generated_at: createdAt,
      })),
      factChecks: (savedMeeting.factChecks || []).map((fact: any, index: number) => ({
        id: `${savedMeeting.id}-fact-${index}`,
        timestamp: createdAt,
        data: {
          statements: [
            {
              statement: fact.statement,
              verdict: fact.verdict,
              explanation: fact.explanation,
              confidence: fact.confidence,
            },
          ],
        },
      })),
      explains: mergedSavedExplanationRows.map((explanation, index) => ({
        id: `${savedMeeting.id}-explain-${index}`,
        timestamp: createdAt,
        data: {
          explanations: [
            {
              concept: explanation.topic,
              explanation: explanation.explanation,
              relevance: explanation.context_relevance,
            },
          ],
        },
      })),
      summary: undefined,
      transcriptionRaw: savedMeeting.transcription,
      insightsCounts: {
        ...(savedMeeting.insights_counts || {}),
        explanations: mergedSavedExplanationRows.length,
      },
      durationSeconds: savedMeeting.duration_seconds,
      isSavedMeeting: true,
      meetingNotes: savedMeeting.meetingNotes ?? savedMeeting.summary?.meetingNotes ?? '',
      meetingNotesImages: savedMeeting.meetingNotesImages ?? savedMeeting.summary?.meetingNotesImages ?? [],
      meetingNotesImageTranscripts: normalizeApiMeetingNotesImageTranscripts(
        savedMeeting.meetingNotesImageTranscripts ??
          savedMeeting.meeting_notes_image_transcripts ??
          savedMeeting.summary?.meetingNotesImageTranscripts ??
          savedMeeting.summary?.meeting_notes_image_transcripts
      ),
    };
  }, [parseTranscription]);

  const fetchMeetingDetail = useCallback(async () => {
    if (!meetingId) return;
    
    try {
      setMeetingDetailLoading(true);
      setMeetingError(null);
      setSummaryTranslateApplied(false);
      setPastMeetingSourceDoc(null);

      if (isSavedMeetingView) {
        let data = await meetingApi.getSavedMeetings();
        let raw = (data?.meetings || []).find(
          (m: any) => String(m?.id ?? m?._id) === String(meetingId)
        );
        if (!raw) {
          const unpromoted = await meetingApi.getUnpromotedSavedMeetings({ limit: 200 });
          raw = (unpromoted?.meetings || []).find(
            (m: any) => String(m?.id ?? m?._id) === String(meetingId)
          );
        }
        if (!raw) {
          setSelectedMeeting(null);
          setSelectedMeetingRaw(null);
          setMeetingError('Saved meeting not found.');
          return;
        }
        const mapped = mapSavedMeetingResponseToSavedMeeting(raw);
        const rawNotes = mapped.meetingNotes ?? '';
        const displayCombined = buildCombinedNotesDisplay(
          rawNotes,
          mapped.meetingNotesImages,
          mapped.meetingNotesImageTranscripts
        );
        const displayNotes = htmlToPlainText(displayCombined) || displayCombined;
        setSelectedMeeting(mapped);
        setSelectedMeetingRaw(raw);
        setMeetingNotesLocal(displayNotes);
        lastSavedNotesRef.current = displayNotes;
        hasUserEditedNotesRef.current = false;
        return;
      }

      const detail = await meetingApi.getPastMeeting(meetingId);
      const detailWithLang = ensureTranscriptDetectedLanguageOnMeetingDoc({
        ...(detail as unknown as Record<string, unknown>),
      }) as unknown as typeof detail;
      setPastMeetingSourceDoc(detailWithLang);
      const mapped = mapApiMeetingToSavedMeeting(detailWithLang);
      const rawNotes = mapped.meetingNotes ?? '';
      const displayCombined = buildCombinedNotesDisplay(
        rawNotes,
        mapped.meetingNotesImages,
        mapped.meetingNotesImageTranscripts
      );
      const displayNotes = htmlToPlainText(displayCombined) || displayCombined;
      setSelectedMeeting(mapped);
      setSelectedMeetingRaw(detail);
      setMeetingNotesLocal(displayNotes);
      lastSavedNotesRef.current = displayNotes;
      hasUserEditedNotesRef.current = false;
    } catch (error) {
      console.error('❌ Error fetching meeting detail:', error);
      setSelectedMeeting(null);
      setSelectedMeetingRaw(null);
      setMeetingError(error instanceof Error ? error.message : 'Failed to load meeting details');
    } finally {
      setMeetingDetailLoading(false);
    }
  }, [meetingId, isSavedMeetingView, mapApiMeetingToSavedMeeting, mapSavedMeetingResponseToSavedMeeting]);

  useEffect(() => {
    fetchMeetingDetail();
  }, [fetchMeetingDetail]);

  useEffect(() => {
    if (!meetingId || isSavedMeetingView) {
      setStoredPastMeetingTranscriptLang('');
      return;
    }
    void getStoredTranscriptLanguageForMeeting(meetingId).then(setStoredPastMeetingTranscriptLang);
  }, [meetingId, isSavedMeetingView]);

  useEffect(() => {
    if (!meetingId || isSavedMeetingView) {
      setPersistedPastMeetingTranslatedToUiLang(null);
      return;
    }
    void getMeetingSummaryTranslatedToForMeeting(meetingId).then((code) => {
      setPersistedPastMeetingTranslatedToUiLang(code.trim() ? code.trim() : null);
    });
  }, [meetingId, isSavedMeetingView]);

  useEffect(() => {
    if (!meetingId || isSavedMeetingView || !pastMeetingSourceDoc) return;
    const inferred = transcriptLanguageCodePastMeetingDetail(pastMeetingSourceDoc, '');
    if (inferred) void setStoredTranscriptLanguageForMeeting(meetingId, inferred);
  }, [meetingId, isSavedMeetingView, pastMeetingSourceDoc]);

  useEffect(() => {
    if (!selectedMeeting || isEditingNotes) return;
    const raw = selectedMeeting.meetingNotes ?? '';
    const displayCombined = buildCombinedNotesDisplay(
      raw,
      selectedMeeting.meetingNotesImages,
      selectedMeeting.meetingNotesImageTranscripts
    );
    const displayNotes = htmlToPlainText(displayCombined) || displayCombined;
    setMeetingNotesLocal(displayNotes);
    lastSavedNotesRef.current = displayNotes;
    hasUserEditedNotesRef.current = false;
  }, [
    isEditingNotes,
    selectedMeeting?.meetingNotes,
    selectedMeeting?.meetingNotesImages,
    selectedMeeting?.meetingNotesImageTranscripts,
  ]);

  const saveNotesToApi = useCallback(async (notesOverride?: string) => {
    if (!meetingId) return;
    const current = notesOverride ?? meetingNotesLocal;
    if (current === lastSavedNotesRef.current) return;
    const resolved = resolveNotesAndImageTranscriptsForSave(
      current,
      selectedMeeting?.meetingNotesImages,
      selectedMeeting?.meetingNotesImageTranscripts,
      selectedMeeting?.meetingNotes
    );
    setNotesSaveStatus('saving');
    try {
      if (isSavedMeetingView && selectedMeeting) {
        const merged: SavedMeeting = {
          ...selectedMeeting,
          meetingNotes: resolved.meetingNotes,
          meetingNotesImageTranscripts: resolved.meetingNotesImageTranscripts,
        };
        const payload = buildSavedMeetingUpdatePayloadFromMapped(merged, resolved.meetingNotes);
        const response = await meetingApi.updateSavedMeeting(meetingId, payload);
        const nextMeetingId = extractSavedMeetingIdFromResponse(response);
        if (nextMeetingId && String(nextMeetingId) !== String(meetingId)) {
          router.replace(
            `/meeting-details?id=${encodeURIComponent(String(nextMeetingId))}&saved=1` as any
          );
          setSelectedMeeting((prev) =>
            prev
              ? {
                  ...prev,
                  id: String(nextMeetingId),
                }
              : prev
          );
        }
      } else {
        await meetingApi.updatePastMeetingNotes(meetingId, {
          meetingNotes: resolved.meetingNotes,
          meetingNotesImageTranscripts: resolved.meetingNotesImageTranscripts,
        });
      }
      lastSavedNotesRef.current = current;
      setSelectedMeeting((prev) =>
        prev
          ? {
              ...prev,
              meetingNotes: resolved.meetingNotes,
              meetingNotesImageTranscripts: resolved.meetingNotesImageTranscripts,
            }
          : prev
      );
      setNotesSaveStatus('saved');
      setTimeout(() => setNotesSaveStatus('idle'), 2000);
    } catch (e) {
      console.error('Failed to save notes:', e);
      setNotesSaveStatus('failed');
      setTimeout(() => setNotesSaveStatus('idle'), 2000);
    }
  }, [meetingId, meetingNotesLocal, isSavedMeetingView, router, selectedMeeting]);

  const openNotesEditor = useCallback(() => {
    const raw = selectedMeeting?.meetingNotes ?? '';
    const imgs = selectedMeeting?.meetingNotesImages;
    const txs = selectedMeeting?.meetingNotesImageTranscripts;
    if (normalizeMeetingNotesImageTranscripts(txs).length > 0) {
      setNotesEditUser(getUserNotesForDisplay(raw, imgs, txs));
      setNotesEditTranscription(getTranscriptionForDisplay(raw, imgs, txs));
    } else {
      const split = splitMeetingNotesForRecapDisplay(meetingNotesLocal, raw, imgs, txs);
      setNotesEditUser(split.user);
      setNotesEditTranscription(split.transcription);
    }
    setIsEditingNotes(true);
  }, [meetingNotesLocal, selectedMeeting?.meetingNotes, selectedMeeting?.meetingNotesImages, selectedMeeting?.meetingNotesImageTranscripts]);

  const closeNotesEditor = useCallback(() => {
    setIsEditingNotes(false);
    const next =
      notesEditTranscription.trim().length > 0
        ? `${notesEditUser.trimEnd()}\n\n${notesEditTranscription.trim()}`
        : notesEditUser;
    if (next !== meetingNotesLocal) {
      hasUserEditedNotesRef.current = true;
      setHasNotesBeenModified(true);
      setMeetingNotesLocal(next);
    }
    if (next !== lastSavedNotesRef.current) {
      void saveNotesToApi(next);
    }
  }, [meetingNotesLocal, notesEditUser, notesEditTranscription, saveNotesToApi]);

  useEffect(() => {
    if (!meetingId || !selectedMeeting || !hasUserEditedNotesRef.current) return;
    if (notesDebounceRef.current) clearTimeout(notesDebounceRef.current);
    notesDebounceRef.current = setTimeout(() => {
      notesDebounceRef.current = null;
      if (meetingNotesLocal !== lastSavedNotesRef.current) {
        saveNotesToApi();
      }
    }, 600);
    return () => {
      if (notesDebounceRef.current) clearTimeout(notesDebounceRef.current);
    };
  }, [meetingNotesLocal, meetingId, selectedMeeting, saveNotesToApi]);

  const handleLoadMeeting = async () => {
    if (!selectedMeeting) return;
    
    console.log('📂 Loading meeting into main session:', selectedMeeting.name);
    setIsLoadingMeetingFromHistory(true);
    const preferredMeetingTitleForResume =
      typeof selectedMeeting.name === 'string' && selectedMeeting.name.trim()
        ? selectedMeeting.name.trim()
        : null;
    const resumeMeta = isSavedMeetingView
      ? ({
          resumeSource: 'saved' as const,
          promotedToSummaryId: selectedMeeting.promotedToSummaryId ?? null,
          linkedSavedMeetingId: null as string | null,
        } as const)
      : ({
          resumeSource: 'past' as const,
          promotedToSummaryId: null as string | null,
          linkedSavedMeetingId: selectedMeeting.linkedSavedMeetingId ?? null,
        } as const);
    setActiveMeeting({
      ...selectedMeeting,
      preferredMeetingTitleForResume,
      resumeMeta,
    } as unknown as PastMeetingListItem);
    await AsyncStorage.setItem('loadMeetingData', JSON.stringify(selectedMeeting));
    await AsyncStorage.setItem('requestTab', 'transcript');

    router.push('/(tabs)');
    
    console.log('✅ Meeting data prepared for loading');
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };
  const deleteMeeting = useCallback(async (id: string) => {
    setDeletingMeetingId(id);
  
    try {
      if (isSavedMeetingView) {
        await meetingApi.deleteSavedMeeting(id);
        await endActiveSessionIfSameDraftId(id);
      } else {
        await meetingApi.deletePastMeeting(id);
      }
      router.back();
    } catch (error) {
      console.error('❌ Error deleting meeting:', error);
      setMeetingError(error instanceof Error ? error.message : 'Failed to delete meeting');
    } finally {
      setDeletingMeetingId(null);
    }
  }, [router, isSavedMeetingView]);
  
  const confirmDeleteMeeting = useCallback(() => {
    if (!selectedMeeting) return;
    
    showAppAlert(
      isSavedMeetingView ? 'Delete saved draft?' : 'Delete Past Meeting?',
      isSavedMeetingView
        ? 'This will permanently remove this saved meeting draft.'
        : 'This will permanently remove the past meeting summary from your history.',
      [
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => deleteMeeting(selectedMeeting.id),
        },
        {
          text: 'Cancel',
          style: 'cancel',
        },
      ]
    );
  }, [deleteMeeting, selectedMeeting, isSavedMeetingView]);
  
  const handleShareMeetingSubmit = useCallback(
    async (email: string, recipientName?: string, emailTemplateLocale?: 'en' | 'es' | 'fr') => {
      if (!meetingId) {
        throw new Error('Missing meeting');
      }
      if (!pastSummaryFeaturesReady) {
        throw new Error(SUMMARY_FEATURES_REQUIRED_MESSAGE);
      }
      const response = await meetingApi.shareMeeting(meetingId, email, recipientName, emailTemplateLocale);
      return response.message || t('share.summarySentSuccess');
    },
    [meetingId, pastSummaryFeaturesReady, t]
  );

  const parseRecapTranscriptLine = useCallback((line: string) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return { speaker: '', timestamp: '', text: '' };
    }

    const bracketMatch = trimmed.match(/^\[(.*?)\]\s*(.*?):\s*(.*)$/);
    if (bracketMatch) {
      const [, rawTimestamp, rawSpeaker, rawText] = bracketMatch;
      return {
        speaker: rawSpeaker?.trim() ?? '',
        timestamp: rawTimestamp?.trim() ?? '',
        text: rawText?.trim() ?? '',
      };
    }

    const colonIndex = trimmed.indexOf(':');
    if (colonIndex !== -1) {
      return {
        speaker: trimmed.slice(0, colonIndex).trim(),
        timestamp: '',
        text: trimmed.slice(colonIndex + 1).trim(),
      };
    }

    return { speaker: '', timestamp: '', text: trimmed };
  }, []);

  const recapContentContainerStyle = useMemo(
    () => ({
      paddingBottom: Math.max(insets.bottom, 24) + 48 + 90,
    }),
    [insets.bottom]
  );

  const translationDocForDisplay = useMemo(() => {
    if (pastMeetingSourceDoc && typeof pastMeetingSourceDoc === 'object') return pastMeetingSourceDoc;
    return selectedMeeting;
  }, [pastMeetingSourceDoc, selectedMeeting]);

  const summaryTranslationLanguageCodes = useMemo(
    () => listSummaryTranslationLanguageCodesForMenu(translationDocForDisplay),
    [translationDocForDisplay]
  );

  const summaryTranslationMenuOptions = useMemo(
    () =>
      summaryTranslationLanguageCodes.map((code) => {
        const entry = findSummaryTranslationEntryForLanguageFull(translationDocForDisplay, code);
        const iso = entry ? summaryTranslationEntryTimestampIso(entry) : null;
        const metaLine = formatSummaryTranslationMenuTimestamp(iso, localeTag);
        const languageName = languageDisplayNameForMenuTag(code, userUiLanguageCode);
        const codeLower = normalizeLanguageCode(code) || code.toLowerCase();
        return {
          key: code,
          label: `${languageName} (${codeLower})`,
          languageName,
          codeLower,
          ...(metaLine ? { metaLine } : {}),
        };
      }),
    [summaryTranslationLanguageCodes, translationDocForDisplay, userUiLanguageCode, localeTag]
  );

  const summaryOriginalCodeLower = useMemo(
    () => normalizeLanguageCode(canonicalSummarySourceLanguageBase(translationDocForDisplay)),
    [translationDocForDisplay]
  );

  const showSummaryTranslationPicker =
    !isSavedMeetingView && recapActiveTab === 'summary' && summaryTranslationLanguageCodes.length > 0;

  useEffect(() => {
    if (!meetingId || isSavedMeetingView) {
      setSummaryDisplayLang('canonical');
      return;
    }
    const codes = listSummaryTranslationLanguageCodesForMenu(translationDocForDisplay);
    if (codes.length === 0) {
      setSummaryDisplayLang('canonical');
      return;
    }
    const preferred = findSummaryTranslationEntryForUiLanguage(translationDocForDisplay, userUiLanguageCode);
    let prefCode = '';
    if (preferred && typeof preferred === 'object') {
      const o = preferred as Record<string, unknown>;
      prefCode = String(o.languageCode ?? o.language ?? '').trim();
    }
    const pickByPref =
      prefCode &&
      (codes.find((c) => c === prefCode) ||
        codes.find((c) => normalizeLanguageCode(c) === normalizeLanguageCode(prefCode)));
    const pickByUi =
      !pickByPref &&
      codes.find((c) => normalizeLanguageCode(c) === normalizeLanguageCode(userUiLanguageCode));
    const finalLang = pickByPref || pickByUi || 'canonical';
    setSummaryDisplayLang(finalLang);
  }, [meetingId, isSavedMeetingView, translationDocForDisplay, userUiLanguageCode]);

  const recapSummary = useMemo(() => {
    const canon = selectedMeeting?.summary;
    if (!canon || typeof canon !== 'object') return undefined;
    if (summaryDisplayLang === 'canonical') return canon;
    return buildDisplaySummaryFromTranslations(
      canon,
      translationDocForDisplay,
      summaryDisplayLang
    ) as typeof canon;
  }, [selectedMeeting?.summary, translationDocForDisplay, summaryDisplayLang]);

  const modusNotesTranslationEntry = useMemo(() => {
    if (summaryDisplayLang === 'canonical') return null;
    return findModusNotesTranslationEntryForUiLanguage(translationDocForDisplay, summaryDisplayLang);
  }, [translationDocForDisplay, summaryDisplayLang]);

  const showTranslateSummaryButton = useMemo(() => {
    const mid = String(meetingId ?? '').trim();
    const normUser = normalizeLanguageCode(userUiLanguageCode);
    const rawDoc = pastMeetingSourceDoc && typeof pastMeetingSourceDoc === 'object' ? pastMeetingSourceDoc : null;
    const detailForLang =
      rawDoc ?? ({ transcription: selectedMeeting?.transcriptionRaw ?? '' } as Record<string, unknown>);
    const fromPast = transcriptLanguageCodePastMeetingDetail(detailForLang, storedPastMeetingTranscriptLang);
    const normTx = normalizeLanguageCode(fromPast);
    const alreadyTranslated = meetingSummaryHasTranslationForUiLanguage(
      translationDocForDisplay,
      userUiLanguageCode
    );
    const persistedMatchesUi =
      !!persistedPastMeetingTranslatedToUiLang &&
      normalizeLanguageCode(persistedPastMeetingTranslatedToUiLang) === normUser &&
      !!normUser;
    const transcriptLen = Array.isArray(selectedMeeting?.transcript) ? selectedMeeting.transcript.length : 0;
    const hasSource = pastMeetingHasTranslatableSource(detailForLang, transcriptLen);
    const langMismatch = !!normTx && !!normUser && normTx !== normUser;

    return (
      !isSavedMeetingView &&
      recapActiveTab === 'summary' &&
      !!mid &&
      !!selectedMeeting?.summary &&
      !alreadyTranslated &&
      !persistedMatchesUi &&
      !summaryTranslateApplied &&
      !meetingDetailLoading &&
      (langMismatch || (!normTx && hasSource))
    );
  }, [
    meetingId,
    isSavedMeetingView,
    recapActiveTab,
    selectedMeeting,
    userUiLanguageCode,
    translationDocForDisplay,
    storedPastMeetingTranscriptLang,
    persistedPastMeetingTranslatedToUiLang,
    summaryTranslateApplied,
    meetingDetailLoading,
  ]);

  const handleTranslatePastMeetingSummary = useCallback(async () => {
    const mid = String(meetingId ?? '').trim();
    if (!mid || isSavedMeetingView || isTranslatingSummary || summaryTranslateApplied) return;
    setIsTranslatingSummary(true);
    try {
      const payload = (await meetingApi.translatePastMeetingSummary(mid, userUiLanguageCode)) as Record<
        string,
        unknown
      >;
      const stWrap = payload.summaryTranslation;
      const st =
        stWrap && typeof stWrap === 'object' ? (stWrap as Record<string, unknown>).summary : undefined;
      const mn = payload.modusNotesTranslation;

      const hasSummary = st && typeof st === 'object';
      const hasMn = mn && typeof mn === 'object';
      if (!hasSummary && !hasMn) {
        showAppAlert(t('common.error'), t('meeting.translateFailed'), [{ text: t('common.ok') }]);
        return;
      }

      setSelectedMeeting((prev) => {
        if (!prev?.summary) return prev;
        const next: SavedMeeting = {
          ...prev,
          summary: { ...prev.summary },
        };
        if (hasSummary) {
          next.summary = { ...next.summary, ...(st as Record<string, unknown>) };
        }
        if (hasMn) {
          const mno = mn as Record<string, unknown>;
          if (mno.formattedAINotes != null) {
            next.formattedAINotes = String(mno.formattedAINotes);
            next.summary = { ...next.summary, formattedAINotes: String(mno.formattedAINotes) };
          }
          if (mno.formattedPromptNotesHistory != null) {
            const hist = normalizeFormattedPromptNotesHistory(mno.formattedPromptNotesHistory);
            next.formattedPromptNotesHistory = hist;
            next.summary = { ...next.summary, formattedPromptNotesHistory: hist };
          }
        }
        return next;
      });
      setPastMeetingSourceDoc((prev: unknown) => {
        if (!prev || typeof prev !== 'object') return prev;
        const p = { ...(prev as Record<string, unknown>) };
        const stWrap = payload.summaryTranslation;
        if (stWrap && typeof stWrap === 'object' && !Array.isArray(stWrap)) {
          const arr = Array.isArray(p.summaryTranslations)
            ? [...(p.summaryTranslations as unknown[])]
            : [];
          arr.push(stWrap);
          p.summaryTranslations = arr;
        }
        const mnWrap = payload.modusNotesTranslation;
        if (mnWrap && typeof mnWrap === 'object' && !Array.isArray(mnWrap)) {
          const arr = Array.isArray(p.modusNotesTranslations)
            ? [...(p.modusNotesTranslations as unknown[])]
            : [];
          arr.push(mnWrap);
          p.modusNotesTranslations = arr;
        }
        return p;
      });
      void setMeetingSummaryTranslatedToForMeeting(mid, userUiLanguageCode);
      void setPastMeetingSummaryDisplayLangForMeeting(mid, userUiLanguageCode);
      setPersistedPastMeetingTranslatedToUiLang(userUiLanguageCode.trim() || null);
      setSummaryTranslateApplied(true);
    } catch (e) {
      console.error('translatePastMeetingSummary:', e);
      showAppAlert(
        t('common.error'),
        e instanceof Error ? e.message : t('meeting.translateFailed'),
        [{ text: t('common.ok') }]
      );
    } finally {
      setIsTranslatingSummary(false);
    }
  }, [
    meetingId,
    isSavedMeetingView,
    isTranslatingSummary,
    summaryTranslateApplied,
    userUiLanguageCode,
    t,
  ]);

  const summaryFormattedAINotes = useMemo(() => {
    const base = selectedMeeting?.formattedAINotes ?? selectedMeeting?.summary?.formattedAINotes ?? null;
    if (modusNotesTranslationEntry?.formattedAINotes != null) {
      return String(modusNotesTranslationEntry.formattedAINotes);
    }
    return base;
  }, [selectedMeeting, modusNotesTranslationEntry]);

  const summaryFormattedPromptNotesHistory = useMemo(() => {
    const base = normalizeFormattedPromptNotesHistory(
      selectedMeeting?.formattedPromptNotesHistory ?? selectedMeeting?.summary?.formattedPromptNotesHistory
    );
    if (modusNotesTranslationEntry?.formattedPromptNotesHistory != null) {
      const trHist = normalizeFormattedPromptNotesHistory(
        modusNotesTranslationEntry.formattedPromptNotesHistory
      );
      // Empty array is still != null; prefer canonical history until translated rows exist.
      if (trHist.length > 0) return trHist;
    }
    return base;
  }, [selectedMeeting, modusNotesTranslationEntry]);

  const hasModusNotesContent =
    !!(String(summaryFormattedAINotes ?? '').trim() ||
      (summaryFormattedPromptNotesHistory?.length ?? 0) > 0) ||
    (!!meetingNotesLocal.trim() && !!meetingId);

  /** User notes, or Modus output already present (e.g. transcript-only) — same Enhance affordance as with user notes. */
  const hasNotesForEnhance = useMemo(
    () =>
      !!meetingNotesLocal.trim() ||
      !!(String(summaryFormattedAINotes ?? '').trim()) ||
      (summaryFormattedPromptNotesHistory?.length ?? 0) > 0,
    [meetingNotesLocal, summaryFormattedAINotes, summaryFormattedPromptNotesHistory]
  );

  const recapNotesSplit = useMemo(() => {
    const raw = selectedMeeting?.meetingNotes ?? '';
    const imgs = selectedMeeting?.meetingNotesImages;
    const txs = selectedMeeting?.meetingNotesImageTranscripts;
    if (normalizeMeetingNotesImageTranscripts(txs).length > 0) {
      return {
        user: getUserNotesForDisplay(raw, imgs, txs),
        transcription: getTranscriptionForDisplay(raw, imgs, txs),
      };
    }
    return splitMeetingNotesForRecapDisplay(meetingNotesLocal, raw, imgs, txs);
  }, [
    meetingNotesLocal,
    selectedMeeting?.meetingNotes,
    selectedMeeting?.meetingNotesImages,
    selectedMeeting?.meetingNotesImageTranscripts,
  ]);

  const handleRegenerateAINotes = useCallback(
    async (summaryPromptId: string) => {
      if (!meetingId || !summaryPromptId) return;
      if (!pastSummaryFeaturesReady) {
        showAppAlert(
          SUMMARY_FEATURES_REQUIRED_TITLE,
          SUMMARY_FEATURES_REQUIRED_MESSAGE,
          [{ text: 'Got it' }],
          { icon: <Sparkles size={48} color="#0D9488" /> }
        );
        return;
      }
      setIsRegeneratingAINotes(true);
      try {
        const formatNotesLang = await getPastMeetingSummaryStoredLangForFormatNotes(meetingId);
        const { formattedPromptNotesHistory } = await meetingApi.regenerateFormatNotes(
          meetingId,
          summaryPromptId,
          formatNotesLang
        );
        setSelectedMeeting((prev) => {
          if (!prev) return prev;
          return { ...prev, formattedPromptNotesHistory };
        });
        setHasNotesBeenModified(false);
      } catch (e) {
        console.error('Failed to regenerate AI notes:', e);
        showAppAlert(
          'Regenerate Failed',
          e instanceof Error ? e.message : 'Could not regenerate AI notes. Please try again.',
          [{ text: 'OK' }]
        );
      } finally {
        setIsRegeneratingAINotes(false);
      }
    },
    [meetingId, pastSummaryFeaturesReady, t]
  );

  const handleToggleActionItem = useCallback(async (item: any, index: number) => {
    if (isSavedMeetingView || !meetingId || !selectedMeeting?.summary?.action_items) return;
    const itemId = item._id ?? item.id ?? index;
    const completed = !(item.completed ?? false);
    const prevMeeting = selectedMeeting;
    setSelectedMeeting((prev) => {
      if (!prev?.summary?.action_items) return prev;
      const updated = [...prev.summary.action_items];
      updated[index] = { ...updated[index], completed };
      return { ...prev, summary: { ...prev.summary, action_items: updated } };
    });
    try {
      const res = await meetingApi.updateActionItem(meetingId, itemId, completed);
      if (res.data?.actionItem) {
        setSelectedMeeting((prev) => {
          if (!prev?.summary?.action_items) return prev;
          const updated = [...prev.summary.action_items];
          updated[index] = { ...updated[index], ...res.data.actionItem };
          return { ...prev, summary: { ...prev.summary, action_items: updated } };
        });
      }
    } catch (e) {
      console.error('Failed to toggle action item:', e);
      setSelectedMeeting(prevMeeting);
    }
  }, [meetingId, selectedMeeting, isSavedMeetingView]);
  const recapSuggestions = useMemo(() => selectedMeeting?.suggestions ?? [], [selectedMeeting]);
  const recapFactCheckStatements = useMemo(() => {
    if (!selectedMeeting?.factChecks) return [];
    return selectedMeeting.factChecks.flatMap((fact) => fact.data?.statements ?? []);
  }, [selectedMeeting]);
  const recapExplanations = useMemo(() => {
    if (!selectedMeeting?.explains) return [];
    return selectedMeeting.explains.flatMap((item) => item.data?.explanations ?? []);
  }, [selectedMeeting]);
  const recapTranscriptLines = useMemo(() => {
    if (selectedMeeting?.transcriptionRaw) {
      return selectedMeeting.transcriptionRaw.split('\n').filter(line => line.trim().length > 0);
    }
    if (selectedMeeting?.transcript) {
      return selectedMeeting.transcript.map((item) => {
        const speakerLabel = item.speakerLabel || (item.speaker === 0 ? 'You' : `Speaker ${item.speaker}`);
        const timestamp = item.timestamp ? new Date(item.timestamp).toLocaleTimeString() : '';
        return `${timestamp ? `[${timestamp}] ` : ''}${speakerLabel}: ${item.text}`;
      });
    }
    return [];
  }, [selectedMeeting]);

  /**
   * Past/saved meeting AFK data — produced via the canonical normalizer
   * (prefers new `afkMoments`/`transcripts`, falls back to legacy mirrors).
   * We feed both the raw API payload (which carries AFK fields) and the mapped
   * meeting (in case the mapped shape adds anything via future extension).
   */
  /**
   * Per-meeting overrides for AFK moments — populated when the user requests a
   * summary from the past/saved view (`POST /api/meeting/afk-moments/summary`).
   * Keyed by `afkSummaryId` so we can hot-merge into normalized `afkMoments`
   * without re-fetching the meeting.
   */
  const [afkMomentOverrides, setAfkMomentOverrides] = useState<Record<string, AfkMoment>>({});

  const pastMeetingAfkData = useMemo(() => {
    const fromRaw = extractMeetingAfkData(selectedMeetingRaw);
    const fromMapped = selectedMeeting
      ? extractMeetingAfkData(selectedMeeting as unknown)
      : { transcripts: [] as TranscriptEntry[], afkMoments: [] as AfkMoment[] };
    const allMoments = [...fromRaw.afkMoments, ...fromMapped.afkMoments];
    const dedupedMap = new Map<string, AfkMoment>();
    for (const m of allMoments) {
      const existing = dedupedMap.get(m.afkSummaryId);
      if (existing) {
        dedupedMap.set(m.afkSummaryId, {
          ...existing,
          ...m,
          summary: m.summary ?? existing.summary ?? null,
        });
      } else {
        dedupedMap.set(m.afkSummaryId, m);
      }
    }
    // Apply local overrides (freshly fetched summaries) on top.
    for (const [id, override] of Object.entries(afkMomentOverrides)) {
      const existing = dedupedMap.get(id);
      dedupedMap.set(id, existing ? { ...existing, ...override } : override);
    }
    const moments = Array.from(dedupedMap.values());
    return {
      moments,
      transcripts: [...fromRaw.transcripts, ...fromMapped.transcripts],
    };
  }, [selectedMeetingRaw, selectedMeeting, afkMomentOverrides]);

  /**
   * Build the AFK-aware transcript for the saved/past meeting view. Prefer the
   * normalized AFK transcripts (which carry per-line `afk`/`afkSummaryId` tags
   * for marker derivation) and fall back to the mapped legacy transcript when
   * the API didn't ship the new fields.
   */
  const pastTranscriptEntries = useMemo<TranscriptEntry[]>(() => {
    if (pastMeetingAfkData.transcripts.length > 0) {
      return pastMeetingAfkData.transcripts;
    }
    if (!selectedMeeting?.transcript) return [];
    const inferAfkIdFromWindow = (timestamp: string): string | undefined => {
      if (!timestamp || pastMeetingAfkData.moments.length === 0) return undefined;
      if (pastMeetingAfkData.moments.length === 1) {
        return pastMeetingAfkData.moments[0].afkSummaryId;
      }
      const ts = new Date(timestamp).getTime();
      if (!Number.isFinite(ts)) return undefined;
      for (const moment of pastMeetingAfkData.moments) {
        const start = moment.startedAt ? new Date(moment.startedAt).getTime() : Number.NaN;
        const end = moment.endedAt ? new Date(moment.endedAt).getTime() : Number.NaN;
        const hasStart = Number.isFinite(start);
        const hasEnd = Number.isFinite(end);
        if (hasStart && hasEnd && ts >= start && ts <= end) return moment.afkSummaryId;
        if (hasStart && !hasEnd && ts >= start) return moment.afkSummaryId;
      }
      return undefined;
    };
    return selectedMeeting.transcript.map((item) => {
      const speakerLabel =
        item.speakerLabel || (item.speaker === 0 ? 'You' : `Speaker ${item.speaker}`);
      const inferredAfkId = inferAfkIdFromWindow(item.timestamp);
      return {
        transcript: item.text,
        text: item.text,
        speaker: typeof item.speaker === 'number' ? item.speaker : speakerLabel,
        timestamp: item.timestamp,
        ...(inferredAfkId ? { afk: true as const, afkSummaryId: inferredAfkId } : {}),
      };
    });
  }, [pastMeetingAfkData.transcripts, pastMeetingAfkData.moments, selectedMeeting]);

  /**
   * Saved/history mode timeline: closing an open AFK segment at end-of-list is
   * acceptable (per spec).
   */
  const pastTranscriptTimeline = useMemo<AfkTimelineItem[]>(
    () =>
      deriveAfkTimeline(pastTranscriptEntries, {
        liveActiveAfkId: null,
        isLive: false,
        moments: pastMeetingAfkData.moments,
      }),
    [pastTranscriptEntries, pastMeetingAfkData.moments]
  );

  const showPastAfkTab = useMemo(
    () => pastMeetingAfkData.moments.length > 0,
    [pastMeetingAfkData.moments]
  );

  /** Tapping the AFK tab from the strip clears any focus and shows all moments. */
  const handleSelectAfkTabFromStrip = useCallback(() => {
    setFocusedAfkSummaryId(null);
    setRecapActiveTab('afk');
  }, []);

  /**
   * Generate (or re-open) an AFK section summary for a saved/past meeting.
   * The transcript is already persisted server-side at this point so we skip
   * the live autosave step. Retries on 404 are handled inside `meetingApi`.
   */
  const handleViewAfkSummaryForPast = useCallback(
    async (afkSummaryId: string) => {
      if (!afkSummaryId || !meetingId) return;
      const existing = pastMeetingAfkData.moments.find(
        (m) => m.afkSummaryId === afkSummaryId
      );
      if (existing?.summary) {
        // Already have it — focus the AFK tab.
        setFocusedAfkSummaryId(afkSummaryId);
        setRecapActiveTab('afk');
        return;
      }
      setAfkSummaryError((prev) => {
        const { [afkSummaryId]: _drop, ...rest } = prev;
        return rest;
      });
      setAfkSummaryLoading((prev) => ({ ...prev, [afkSummaryId]: true }));
      setFocusedAfkSummaryId(afkSummaryId);
      setRecapActiveTab('afk');

      try {
        const result = await meetingApi.postAfkMomentSummary({
          meetingId: String(meetingId),
          afkSummaryId,
        });
        const single = result.afkMoment
          ? extractMeetingAfkData({ afkMoments: [result.afkMoment] }).afkMoments[0]
          : undefined;
        const all = Array.isArray(result.afkMoments)
          ? extractMeetingAfkData({ afkMoments: result.afkMoments }).afkMoments
          : [];
        setAfkMomentOverrides((prev) => {
          const next = { ...prev };
          if (single) next[single.afkSummaryId] = single;
          for (const m of all) {
            next[m.afkSummaryId] = m;
          }
          return next;
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Failed to generate AFK summary';
        setAfkSummaryError((prev) => ({ ...prev, [afkSummaryId]: message }));
      } finally {
        setAfkSummaryLoading((prev) => {
          const { [afkSummaryId]: _drop, ...rest } = prev;
          return rest;
        });
      }
    },
    [meetingId, pastMeetingAfkData.moments]
  );

  useEffect(() => {
    if (recapActiveTab === 'afk' && !showPastAfkTab) {
      setRecapActiveTab('transcript');
      setFocusedAfkSummaryId(null);
    }
  }, [recapActiveTab, showPastAfkTab]);

  const sentimentPill = useMemo(() => {
    const raw = recapSummary?.sentiment?.toLowerCase?.() ?? '';
    if (!raw) return null;
    if (/\b(positive|optimistic|good|great|happy)\b/.test(raw)) return { label: 'Positive', mood: 'positive' as const };
    if (/\b(negative|pessimistic|bad|concern|frustrat)\b/.test(raw)) return { label: 'Negative', mood: 'negative' as const };
    if (/\b(neutral|mixed|moderate)\b/.test(raw)) return { label: 'Neutral', mood: 'neutral' as const };
    return { label: raw.slice(0, 20) + (raw.length > 20 ? '…' : ''), mood: 'neutral' as const };
  }, [recapSummary?.sentiment]);

  return (
    <View style={styles.container}>
      {/* Header con botón de back */}
      <View style={styles.modalHeaderActions}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Ionicons name="chevron-back" size={28} color="#fff" />
        </TouchableOpacity>
        <View style={{ flex: 1 }} />
        {meetingId && (
          <>
            {recapActiveTab === 'summary' && notesSaveStatus !== 'idle' && (
              <View
                    style={[
                      styles.saveIndicator,
                      notesSaveStatus === 'failed' && styles.saveIndicatorFailed,
                    ]}
                  >
                    {notesSaveStatus === 'saving' && (
                      <>
                        <ActivityIndicator size="small" color="rgba(255,255,255,0.8)" />
                        <AppText style={styles.saveIndicatorText}>Saving…</AppText>
                      </>
                    )}
                    {notesSaveStatus === 'saved' && (
                      <>
                        <Ionicons name="checkmark" size={14} color="#0D9488" />
                        <AppText style={styles.saveIndicatorTextSaved}>Saved</AppText>
                      </>
                    )}
                    {notesSaveStatus === 'failed' && (
                      <>
                        <AppText style={styles.saveIndicatorTextFailed}>Save failed — retrying</AppText>
                        <TouchableOpacity
                          onPress={() => void saveNotesToApi()}
                          style={styles.saveIndicatorRetry}
                          activeOpacity={0.7}
                        >
                          <AppText style={styles.saveIndicatorRetryText}>Retry</AppText>
                        </TouchableOpacity>
                      </>
                    )}
                  </View>
            )}
            <View style={styles.headerShareActions}>
              {showSummaryTranslationPicker ? (
                <MeetingSummaryTranslationPicker
                  visible
                  options={summaryTranslationMenuOptions}
                  selectedKey={summaryDisplayLang}
                  onSelect={setSummaryDisplayLang}
                  menuTitle={t('meeting.summaryLanguageMenuTitle')}
                  originalHeading={t('meeting.summaryOriginalMenuHeading')}
                  originalCodeLower={summaryOriginalCodeLower}
                  originalSubtitle={t('meeting.summaryOriginalMenuSubtitle')}
                  showAlternateLanguagesDot={
                    summaryDisplayLang === 'canonical' && summaryTranslationLanguageCodes.length > 0
                  }
                />
              ) : null}
              {showTranslateSummaryButton ? (
                <TouchableOpacity
                  onPress={() => void handleTranslatePastMeetingSummary()}
                  disabled={isTranslatingSummary}
                  style={[
                    styles.translateHeaderButton,
                    isTranslatingSummary && styles.translateHeaderButtonDisabled,
                  ]}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel={t('meeting.translateToMyLanguage')}
                >
                  {isTranslatingSummary ? (
                    <ActivityIndicator size="small" color="#57d6d2" />
                  ) : (
                    <Ionicons name="language-outline" size={22} color="#57d6d2" />
                  )}
                  <AppText style={styles.translateHeaderButtonText} numberOfLines={1}>
                    {isTranslatingSummary
                      ? t('meeting.translatingToMyLanguage')
                      : t('meeting.translateSummaryShort')}
                  </AppText>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                onPress={() => {
                  if (!pastSummaryFeaturesReady) {
                    showAppAlert(
                      t('premium.almostThere'),
                      t('premium.continueAndSave'),
                      [{ text: t('common.gotIt') }],
                      { icon: <Sparkles size={48} color="#0D9488" /> }
                    );
                    return;
                  }
                  setShowShareModal(true);
                }}
                style={[styles.shareButton, !pastSummaryFeaturesReady && { opacity: 0.5 }]}
                activeOpacity={0.7}
                accessibilityHint={
                  pastSummaryFeaturesReady
                    ? undefined
                    : t('meeting.shareMeetingHintA11y')
                }
              >
                <Ionicons name="share-outline" size={24} color="#fff" />
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>

      <View style={styles.modalHeader}>
        <View style={styles.modalHeaderContent}>
          <AppText style={styles.summaryModalTitle} numberOfLines={1} ellipsizeMode="tail">
            {recapSummary?.title || selectedMeeting?.name || 'Meeting Summary'}
          </AppText>
          <View style={styles.modalHeaderDateRow}>
            {recapSummary?.generated_at || (isSavedMeetingView && selectedMeeting?.date) ? (
              <View style={styles.modalHeaderDateWrap}>
                <CalendarDaysIcon size={16} color="#E3E0E1" />
                <AppText style={styles.modalDate}>
                  {formatDate(recapSummary?.generated_at || selectedMeeting?.date || '')}
                </AppText>
              </View>
            ) : null}
            <View style={{ flex: 1 }} />
            {sentimentPill ? (
              <View style={[
                styles.sentimentPill,
                sentimentPill.mood === 'positive' && styles.sentimentPill_positive,
                sentimentPill.mood === 'negative' && styles.sentimentPill_negative,
                sentimentPill.mood === 'neutral' && styles.sentimentPill_neutral,
              ]}>
                <AppText style={styles.sentimentPillText}>{sentimentPill.label}</AppText>
              </View>
            ) : null}
          </View>
        </View>
      </View>

      <View style={styles.summaryContinueContainer}>
        <TouchableOpacity
          onPress={handleLoadMeeting}
          disabled={isAnotherMeetingActive}
          style={[
            styles.summaryContinueButton,
            isAnotherMeetingActive && styles.summaryContinueButtonDisabled,
          ]}
        >
          <AudioLinesIcon size={20} color="#FFFFFF" />
          <AppText
            style={[
              styles.summaryContinueButtonText,
              isAnotherMeetingActive && styles.summaryContinueButtonTextDisabled,
            ]}
          >
            Continue Meeting
          </AppText>
        </TouchableOpacity>
      </View>

      {meetingError ? (
        <View style={styles.summaryErrorBox}>
          <Ionicons name="warning-outline" size={20} color="#f59e0b" />
          <AppText style={styles.summaryErrorText}>{meetingError}</AppText>
          <TouchableOpacity
            style={styles.summaryRetryButton}
            onPress={fetchMeetingDetail}
          >
            <AppText style={styles.summaryRetryButtonText}>Try Again</AppText>
          </TouchableOpacity>
        </View>
      ) : meetingDetailLoading || !selectedMeeting ? (
        <View style={styles.summaryLoading}>
          <ActivityIndicator size="large" color="#0D9488" />
          <AppText style={styles.summaryLoadingText}>Loading meeting details…</AppText>
        </View>
      ) : (
        <>
          <View style={styles.tabContainer}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <TouchableOpacity
                style={[styles.tab, recapActiveTab === 'summary' && styles.activeTab]}
                onPress={() => setRecapActiveTab('summary')}
              >
                <AppText style={[styles.tabText, recapActiveTab === 'summary' && styles.activeTabText]}>
                  Summary
                </AppText>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.tab, recapActiveTab === 'transcript' && styles.activeTab]}
                onPress={() => setRecapActiveTab('transcript')}
              >
                <AppText style={[styles.tabText, recapActiveTab === 'transcript' && styles.activeTabText]}>
                  Transcript
                </AppText>
              </TouchableOpacity>

              {showPastAfkTab ? (
                <TouchableOpacity
                  style={[styles.tab, recapActiveTab === 'afk' && styles.activeTab]}
                  onPress={handleSelectAfkTabFromStrip}
                >
                  <AppText style={[styles.tabText, recapActiveTab === 'afk' && styles.activeTabText]}>
                    AFK ({pastMeetingAfkData.moments.length})
                  </AppText>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity
                style={[styles.tab, recapActiveTab === 'suggestions' && styles.activeTab]}
                onPress={() => setRecapActiveTab('suggestions')}
              >
                <AppText style={[styles.tabText, recapActiveTab === 'suggestions' && styles.activeTabText]}>
                  Suggestions ({recapSuggestions.length})
                </AppText>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.tab, recapActiveTab === 'factChecks' && styles.activeTab]}
                onPress={() => setRecapActiveTab('factChecks')}
              >
                <AppText style={[styles.tabText, recapActiveTab === 'factChecks' && styles.activeTabText]}>
                  Fact Checks ({recapFactCheckStatements.length})
                </AppText>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.tab, recapActiveTab === 'explains' && styles.activeTab]}
                onPress={() => setRecapActiveTab('explains')}
              >
                <AppText style={[styles.tabText, recapActiveTab === 'explains' && styles.activeTabText]}>
                  Explain ({recapExplanations.length})
                </AppText>
              </TouchableOpacity>
            </ScrollView>
          </View>

          <ScrollView
            style={styles.modalContent}
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled
            contentContainerStyle={recapContentContainerStyle}
          >
            {recapActiveTab === 'summary' ? (
              <View style={styles.summarySectionGroup}>
                {/* 1. Your notes */}
                <View style={styles.summarySectionCard}>
                  <View style={styles.summaryNotesCardHeader}>
                    <AppText style={styles.summarySectionHeading}>✏️ Notes</AppText>
                    <View style={styles.summaryNotesHeaderRight}>
                      <TouchableOpacity
                        style={styles.notesEditButton}
                        onPress={openNotesEditor}
                        activeOpacity={0.7}
                      >
                        <Ionicons name="pencil" size={18} color="#0D9488" />
                        <AppText style={styles.notesEditButtonText}>Edit</AppText>
                      </TouchableOpacity>
                    </View>
                  </View>
                  <View style={styles.unifiedNotesBlock}>
                    <View style={styles.notesMarkdownPreviewWrap}>
                      <NotesMarkdownWebPreview
                        markdown={recapNotesSplit.user}
                        placeholder={t('meeting.noNotesYetEditable')}
                      />
                    </View>
                    {recapNotesSplit.transcription.trim() ? (
                      <View style={styles.recapTranscriptionBelowNotes}>
                        <TranscriptionReadOnlyBlocks transcriptionText={recapNotesSplit.transcription} />
                      </View>
                    ) : null}

                    <NotesEditorModal
                      visible={isEditingNotes}
                      value={notesEditUser}
                      onChangeText={(t) => {
                        hasUserEditedNotesRef.current = true;
                        setHasNotesBeenModified(true);
                        setNotesEditUser(t);
                      }}
                      transcriptionValue={notesEditTranscription}
                      onTranscriptionChange={(t) => {
                        hasUserEditedNotesRef.current = true;
                        setHasNotesBeenModified(true);
                        setNotesEditTranscription(t);
                      }}
                      onImageUrlSuccess={(url) => {
                        setSelectedMeeting((prev) =>
                          prev
                            ? { ...prev, meetingNotesImages: [...(prev.meetingNotesImages || []), url] }
                            : prev
                        );
                      }}
                      onImageTranscriptEntry={(entry) => {
                        setSelectedMeeting((prev) =>
                          prev
                            ? {
                                ...prev,
                                meetingNotesImageTranscripts: [
                                  ...(prev.meetingNotesImageTranscripts || []),
                                  {
                                    imageUrl: entry.imageUrl,
                                    transcribedText: entry.transcribedText,
                                    ...(entry.shortDescription
                                      ? { shortDescription: entry.shortDescription }
                                      : {}),
                                  },
                                ],
                              }
                            : prev
                        );
                      }}
                      onClose={closeNotesEditor}
                      showCameraAction
                      meetingId={meetingId}
                      placeholder="Add or edit notes..."
                    />
                  </View>
                </View>

                {/* 2. Modus' notes */}
                {hasModusNotesContent ? (
                  <View style={styles.summarySectionCard}>
                    <View style={[styles.unifiedNotesBlock, styles.unifiedNotesBlockCardTop]}>
                      <ModusAINotesSection
                        key={meetingId}
                        meetingScopeId={meetingId}
                        formattedAINotes={summaryFormattedAINotes}
                        formattedPromptNotesHistory={summaryFormattedPromptNotesHistory}
                        speakerLabels={selectedMeeting?.speakerLabels}
                        enhanceSlot={
                          <TouchableOpacity
                            style={[
                              styles.notesEditButton,
                              (isRegeneratingAINotes ||
                                !hasNotesForEnhance ||
                                !pastSummaryFeaturesReady) &&
                                styles.regenerateButtonDisabled,
                            ]}
                            onPress={() => {
                              if (!pastSummaryFeaturesReady) {
                                showAppAlert(
                                  SUMMARY_FEATURES_REQUIRED_TITLE,
                                  SUMMARY_FEATURES_REQUIRED_MESSAGE,
                                  [{ text: 'Got it' }],
                                  { icon: <Sparkles size={48} color="#0D9488" /> }
                                );
                                return;
                              }
                              setShowEnhanceNotesSheet(true);
                            }}
                            disabled={isRegeneratingAINotes || !hasNotesForEnhance}
                            activeOpacity={0.7}
                          >
                            {isRegeneratingAINotes ? (
                              <ActivityIndicator size="small" color="#0D9488" />
                            ) : (
                              <>
                                <Sparkles size={18} color="#0D9488" />
                                <AppText style={styles.notesEditButtonText}>Enhance notes</AppText>
                              </>
                            )}
                          </TouchableOpacity>
                        }
                      />
                    </View>
                  </View>
                ) : null}

                {/* 3. Action Items */}
                {recapSummary?.action_items?.length ? (
                  <View style={styles.summarySectionCard}>
                    <AppText style={styles.summarySectionHeading}>Action Items</AppText>
                    <View style={styles.summaryBulletList}>
                      {recapSummary.action_items.map((item: any, index: number) => {
                        const completed = item.completed ?? false;
                        return (
                          <TouchableOpacity
                            key={item._id ?? item.id ?? index}
                            style={styles.summaryBulletItem}
                            onPress={() => handleToggleActionItem(item, index)}
                            activeOpacity={0.7}
                          >
                            <View style={[styles.summaryActionCheckbox, completed && styles.summaryActionCheckboxChecked]}>
                              {completed ? <Ionicons name="checkmark" size={14} color="#ffffff" /> : null}
                            </View>
                            <View style={styles.summaryActionContent}>
                              <AppText style={[styles.summaryBulletText, completed && styles.summaryActionTextCompleted]}>{item.action}</AppText>
                              {item.owner ? (
                                <AppText style={styles.summaryActionOwner}>Owner: {item.owner}</AppText>
                              ) : null}
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                ) : null}

                {/* 4. Overview */}
                <View style={styles.summarySectionCard}>
                  <AppText style={styles.summarySectionHeading}>Overview</AppText>
                  <AppText style={styles.summarySectionBody}>
                    {recapSummary?.overview || 'No overview available yet.'}
                  </AppText>
                </View>

                {/* 5. Key Points (dropdown) */}
                {recapSummary?.key_points?.length ? (
                  <View style={styles.summarySectionCard}>
                    <TouchableOpacity
                      style={styles.keyPointsHeader}
                      onPress={() => setKeyPointsExpanded((v) => !v)}
                      activeOpacity={0.7}
                    >
                      <AppText style={styles.summarySectionHeading}>Key Points</AppText>
                      <Ionicons name={keyPointsExpanded ? 'chevron-up' : 'chevron-down'} size={20} color="#9CA7B3" />
                    </TouchableOpacity>
                    {keyPointsExpanded ? (
                      <View style={styles.summaryBulletList}>
                        {recapSummary.key_points.map((point: string, index: number) => (
                          <View key={index} style={styles.summaryBulletItem}>
                            <View style={styles.summaryBulletDot} />
                            <AppText style={styles.summaryBulletText}>{point}</AppText>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                ) : null}

                {/* 6. Participants */}
                {recapSummary?.participants?.length ? (
                  <View style={styles.summarySectionCard}>
                    <AppText style={styles.summarySectionHeading}>Participants</AppText>
                    <View style={styles.summaryChipRow}>
                      {recapSummary.participants.map((participant: string, index: number) => (
                        <View key={index} style={styles.summaryChip}>
                          <AppText style={styles.summaryChipText}>{participant}</AppText>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}

                {/* 7. Your Images */}
                {selectedMeeting?.meetingNotesImages?.length ? (
                  <View style={styles.summarySectionCard}>
                    <AppText style={styles.summarySectionHeading}>Your Images Files</AppText>
                    <View style={styles.summaryImagesGrid}>
                      {selectedMeeting.meetingNotesImages.map((url: string, i: number) => (
                        <Image key={i} source={{ uri: url }} style={styles.summaryImagesGridItem} />
                      ))}
                    </View>
                  </View>
                ) : null}
              </View>
            ) : recapActiveTab === 'transcript' ? (
              <View style={styles.summaryTranscriptContainer}>
                {pastTranscriptTimeline.length === 0 && recapTranscriptLines.length === 0 ? (
                  <AppText style={styles.summaryEmptyText}>No transcript saved.</AppText>
                ) : pastTranscriptTimeline.length > 0 ? (
                  pastTranscriptTimeline.map((node, nodeIndex) => {
                    if (node.kind === 'afk_start') {
                      const startedAt =
                        node.startedAt ??
                        pastMeetingAfkData.moments.find(
                          (m) => m.afkSummaryId === node.afkSummaryId
                        )?.startedAt;
                      const label = startedAt
                        ? new Date(startedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '';
                      return (
                        <View
                          key={`past-afk-start-${node.afkSummaryId}-${nodeIndex}`}
                          style={styles.afkMarkerStartRow}
                        >
                          <View style={styles.afkMarkerLine} />
                          <AppText style={styles.afkMarkerLabel}>
                            AFK Mode Started{label ? ` · ${label}` : ''}
                          </AppText>
                          <View style={styles.afkMarkerLine} />
                        </View>
                      );
                    }
                    if (node.kind === 'afk_end') {
                      const endedAt =
                        node.endedAt ??
                        pastMeetingAfkData.moments.find(
                          (m) => m.afkSummaryId === node.afkSummaryId
                        )?.endedAt;
                      const label = endedAt
                        ? new Date(endedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '';
                      const isLoading = !!afkSummaryLoading[node.afkSummaryId];
                      const errMsg = afkSummaryError[node.afkSummaryId];
                      return (
                        <View
                          key={`past-afk-end-${node.afkSummaryId}-${nodeIndex}`}
                          style={styles.afkMarkerEndRow}
                        >
                          <View style={styles.afkMarkerEndLineRow}>
                            <View style={styles.afkMarkerLine} />
                            <AppText style={styles.afkMarkerLabel}>
                              AFK Mode Ended{label ? ` · ${label}` : ''}
                            </AppText>
                            <View style={styles.afkMarkerLine} />
                          </View>
                          <TouchableOpacity
                            style={styles.afkMarkerSummaryButton}
                            onPress={() => handleViewAfkSummaryForPast(node.afkSummaryId)}
                            disabled={isLoading}
                            activeOpacity={0.85}
                          >
                            {isLoading ? (
                              <ActivityIndicator size="small" color="#FFFFFF" />
                            ) : (
                              <AppText style={styles.afkMarkerSummaryButtonText}>
                                View Summary
                              </AppText>
                            )}
                          </TouchableOpacity>
                          {errMsg ? (
                            <AppText style={styles.afkMarkerError}>{errMsg}</AppText>
                          ) : null}
                        </View>
                      );
                    }
                    const entry = node.entry;
                    const speakerLabel =
                      typeof entry.speaker === 'number'
                        ? entry.speaker === 0
                          ? 'You'
                          : `Speaker ${entry.speaker}`
                        : entry.speaker || 'Participant';
                    const timestampLabel = entry.timestamp
                      ? new Date(entry.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '';
                    const text = entry.transcript || entry.text || '';
                    return (
                      <View
                        key={`past-line-${nodeIndex}-${entry.timestamp}`}
                        style={[
                          styles.summaryTranscriptCard,
                          entry.afk && styles.summaryTranscriptCardAfkAccent,
                        ]}
                      >
                        <View style={styles.summaryTranscriptHeader}>
                          <AppText style={styles.summaryTranscriptSpeaker}>
                            {speakerLabel}
                          </AppText>
                          {timestampLabel ? (
                            <AppText style={styles.summaryTranscriptTimestamp}>
                              {timestampLabel}
                            </AppText>
                          ) : null}
                        </View>
                        <AppText style={styles.summaryTranscriptText}>{text}</AppText>
                      </View>
                    );
                  })
                ) : (
                  recapTranscriptLines.map((line, index) => {
                    const { speaker, timestamp, text } = parseRecapTranscriptLine(line);
                    if (!text) {
                      return null;
                    }

                    return (
                      <View key={`recap-line-${index}`} style={styles.summaryTranscriptCard}>
                        <View style={styles.summaryTranscriptHeader}>
                          <AppText style={styles.summaryTranscriptSpeaker}>{speaker || 'Participant'}</AppText>
                          {timestamp ? (
                            <AppText style={styles.summaryTranscriptTimestamp}>{timestamp}</AppText>
                          ) : null}
                        </View>
                        <AppText style={styles.summaryTranscriptText}>{text}</AppText>
                      </View>
                    );
                  })
                )}
              </View>
            ) : recapActiveTab === 'suggestions' ? (
              recapSuggestions.length === 0 ? (
                <AppText style={styles.summaryEmptyText}>No suggestions saved.</AppText>
              ) : (
                recapSuggestions.map((suggestion, index) => (
                  <View key={suggestion.id || index} style={styles.summarySuggestionCard}>
                    <AppText style={styles.summarySuggestionTitle}>{suggestion.title}</AppText>
                    <AppText style={styles.summarySuggestionDescription}>{suggestion.summary}</AppText>
                    {suggestion.priority ? (
                      <AppText style={styles.summarySuggestionMeta}>Priority: {suggestion.priority}</AppText>
                    ) : null}
                  </View>
                ))
              )
            ) : recapActiveTab === 'factChecks' ? (
              recapFactCheckStatements.length === 0 ? (
                <AppText style={styles.summaryEmptyText}>No fact checks saved.</AppText>
              ) : (
                recapFactCheckStatements.map((statement: any, index: number) => (
                  <View key={index} style={styles.summaryFactCard}>
                    <AppText style={styles.summaryFactStatement}>
                      {withLiteralQuotes(statement.statement)}
                    </AppText>
                    <AppText style={styles.summaryFactVerdict}>Verdict: {statement.verdict}</AppText>
                    <AppText style={styles.summaryFactExplanation}>{statement.explanation}</AppText>
                    {statement.confidence ? (
                      <AppText style={styles.summaryFactConfidence}>Confidence: {statement.confidence}</AppText>
                    ) : null}
                  </View>
                ))
              )
            ) : recapActiveTab === 'afk' ? (
              <View style={styles.summarySectionGroup}>
                {(() => {
                  const allMoments = pastMeetingAfkData.moments;
                  if (allMoments.length === 0) {
                    return (
                      <View style={styles.summarySectionCard}>
                        <AppText style={styles.summaryEmptyText}>
                          No AFK summaries for this meeting.
                        </AppText>
                      </View>
                    );
                  }
                  const visibleMoments = focusedAfkSummaryId
                    ? allMoments.filter(
                        (m) => m.afkSummaryId === focusedAfkSummaryId
                      )
                    : allMoments;
                  if (visibleMoments.length === 0) {
                    return (
                      <View style={styles.summarySectionCard}>
                        <AppText style={styles.summaryEmptyText}>
                          AFK section not found.
                        </AppText>
                      </View>
                    );
                  }
                  return (
                    <>
                      {focusedAfkSummaryId ? (
                        <TouchableOpacity
                          style={styles.afkFocusReset}
                          onPress={() => setFocusedAfkSummaryId(null)}
                          activeOpacity={0.85}
                        >
                          <AppText style={styles.afkFocusResetText}>
                            Show all AFK summaries
                          </AppText>
                        </TouchableOpacity>
                      ) : null}
                      {visibleMoments.map((moment) => {
                        const start = moment.startedAt
                          ? new Date(moment.startedAt).toLocaleString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '';
                        const end = moment.endedAt
                          ? new Date(moment.endedAt).toLocaleString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '…';
                        const isLoading = !!afkSummaryLoading[moment.afkSummaryId];
                        const errMsg = afkSummaryError[moment.afkSummaryId];
                        return (
                          <View
                            key={`past-afk-${moment.afkSummaryId}`}
                            style={styles.summarySectionCard}
                          >
                            <AppText style={styles.summarySectionHeading}>
                              AFK Catch-up · {start} – {end}
                            </AppText>
                            {moment.summary ? (
                              <>
                                <AppText style={styles.summarySectionBody}>
                                  {moment.summary.overview ||
                                    'No overview generated for this AFK moment.'}
                                </AppText>
                                {moment.summary.key_points?.length ? (
                                  <View style={styles.summaryBulletList}>
                                    {moment.summary.key_points.map(
                                      (point: string, idx: number) => (
                                        <View key={idx} style={styles.summaryBulletItem}>
                                          <View style={styles.summaryBulletDot} />
                                          <AppText style={styles.summaryBulletText}>
                                            {point}
                                          </AppText>
                                        </View>
                                      )
                                    )}
                                  </View>
                                ) : null}
                              </>
                            ) : (
                              <>
                                <AppText style={styles.summarySectionBody}>
                                  No summary generated for this AFK moment yet.
                                </AppText>
                                <TouchableOpacity
                                  style={styles.afkMarkerSummaryButton}
                                  onPress={() =>
                                    handleViewAfkSummaryForPast(moment.afkSummaryId)
                                  }
                                  disabled={isLoading}
                                  activeOpacity={0.85}
                                >
                                  {isLoading ? (
                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                  ) : (
                                    <AppText style={styles.afkMarkerSummaryButtonText}>
                                      View Summary
                                    </AppText>
                                  )}
                                </TouchableOpacity>
                                {errMsg ? (
                                  <AppText style={styles.afkMarkerError}>
                                    {errMsg}
                                  </AppText>
                                ) : null}
                              </>
                            )}
                          </View>
                        );
                      })}
                    </>
                  );
                })()}
              </View>
            ) : (
              recapExplanations.length === 0 ? (
                <AppText style={styles.summaryEmptyText}>No explanations saved.</AppText>
              ) : (
                recapExplanations.map((explanation: any, index: number) => {
                  const { main, takeaways } = splitPersistedExplanationMainAndTakeaways(
                    String(explanation.explanation ?? '')
                  );
                  return (
                    <View key={index} style={styles.summaryExplainCard}>
                      <AppText style={styles.summaryExplainTopic}>
                        {withLiteralQuotes(explanation.concept || explanation.topic)}
                      </AppText>
                      <AppText style={styles.summaryExplainText}>{main}</AppText>
                      {takeaways ? (
                        <>
                          <AppText style={styles.summaryExplainTakeawaysHeading}>Key takeaways</AppText>
                          <AppText style={styles.summaryExplainText}>{takeaways}</AppText>
                        </>
                      ) : null}
                      {explanation.relevance && (
                        <AppText style={styles.summaryExplainRelevance}>
                          Context relevance: {explanation.relevance}
                        </AppText>
                      )}
                    </View>
                  );
                })
              )
            )}
            <TouchableOpacity
            style={[
                styles.deleteButton,
                deletingMeetingId === meetingId && styles.deleteButtonDisabled,
            ]}
            onPress={confirmDeleteMeeting}
            disabled={deletingMeetingId === meetingId}
            >
            {deletingMeetingId === meetingId ? (
                <ActivityIndicator size="small" color="#f87171" />
            ) : (
                <AppText style={styles.deleteButtonText}>Delete Meeting</AppText>
            )}
            </TouchableOpacity>
          </ScrollView>
            <AskAIPanel
              meetingId={meetingId}
              bottomInset={0}
              hasTranscript={Boolean(
                selectedMeeting &&
                  ((selectedMeeting.transcript?.length ?? 0) > 0 ||
                    Boolean(selectedMeeting.transcriptionRaw?.trim()))
              )}
            />
            <EnhanceNotesPromptSheet
              visible={showEnhanceNotesSheet}
              promptCategoryFilter="enhanced_notes"
              onClose={() => setShowEnhanceNotesSheet(false)}
              onConfirm={(prompt) => {
                void handleRegenerateAINotes(prompt._id);
              }}
              confirmLabel="Continue"
              title="What type of note?"
            />
        </>
      )}
      <ShareMeetingSheet
        visible={showShareModal}
        onClose={() => setShowShareModal(false)}
        userEmail={user?.email}
        defaultEmailTemplateLocale={userUiLanguageCode}
        onShare={handleShareMeetingSubmit}
      />
    </View>
    
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0E0E0E',
  },
  modalHeaderActions: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 12,
  },
  backButton: {
    padding: 8,
    minWidth: 40,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHeader: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalHeaderContent: {
    flex: 1,
    marginRight: 16,
  },
  summaryModalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 8,
  },
  modalDate: {
    fontSize: 14,
    color: '#9ca3af',
    marginLeft: 6,
  },
  modalHeaderDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  modalHeaderDateWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sentimentPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  sentimentPill_positive: {
    backgroundColor: 'rgba(34, 197, 94, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.5)',
  },
  sentimentPill_negative: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.4)',
  },
  sentimentPill_neutral: {
    backgroundColor: 'rgba(156, 163, 175, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(156, 163, 175, 0.4)',
  },
  sentimentPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#E5E7EB',
  },
  summaryContinueContainer: {
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  summaryContinueButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#0D9488',
    paddingVertical: 12,
    gap: 10,
  },
  summaryContinueButtonDisabled: {
    backgroundColor: '#4B5563',
  },
  summaryContinueButtonText: {
    color: '#D7E9ED',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: 'Outfit-SemiBold',
  },
  summaryContinueButtonTextDisabled: {
    color: '#9CA3AF',
  },
  headerShareActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  translateHeaderButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    maxWidth: 148,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(87, 214, 210, 0.35)',
    backgroundColor: 'rgba(87, 214, 210, 0.12)',
  },
  translateHeaderButtonDisabled: {
    opacity: 0.75,
  },
  translateHeaderButtonText: {
    flexShrink: 1,
    color: '#E5F9F7',
    fontSize: 13,
    fontWeight: '600',
  },
  summaryErrorBox: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.35)',
    backgroundColor: 'rgba(250, 204, 21, 0.15)',
    padding: 16,
    gap: 10,
    marginHorizontal: 20,
    marginTop: 12,
  },
  summaryErrorText: {
    color: '#fbbf24',
    fontSize: 14,
    lineHeight: 20,
  },
  summaryRetryButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.45)',
    backgroundColor: 'rgba(250, 204, 21, 0.25)',
  },
  summaryRetryButtonText: {
    color: '#7c2d12',
    fontSize: 13,
    fontWeight: '600',
  },
  summaryLoading: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 12,
  },
  summaryLoadingText: {
    color: '#9CA7B3',
    fontSize: 14,
  },
  tabContainer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 4,
    marginRight: 8,
    gap: 6,
    backgroundColor: '#231F20',
  },
  activeTab: {
    backgroundColor: '#EBF4F6',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#E3E0E1',
    fontFamily: 'Outfit-SemiBold',
  },
  activeTabText: {
    color: '#4892A7',
    fontWeight: '600',
  },
  modalContent: {
    flex: 1,
    backgroundColor: '#0E0E0F',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  summarySectionGroup: {
    gap: 18,
    paddingBottom: 24,
  },
  summarySectionCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    padding: 16,
    gap: 10,
  },
  regenerateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(13, 148, 136, 0.2)',
  },
  regenerateButtonDisabled: {
    opacity: 0.7,
  },
  regenerateButtonText: {
    color: '#0D9488',
    fontSize: 13,
    fontWeight: '600',
  },
  summarySectionHeading: {
    color: '#E5E7EB',
    fontSize: 15,
    fontWeight: '700',
  },
  summarySectionBody: {
    color: '#FFFFFF',
    fontSize: 14,
    lineHeight: 20,
  },
  unifiedNotesBlock: {
    marginTop: 16,
    gap: 8,
  },
  notesMarkdownPreviewWrap: {
    minHeight: 140,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  recapTranscriptionBelowNotes: {
    marginTop: 24,
    paddingTop: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  unifiedNotesBlockCardTop: {
    marginTop: 0,
  },
  unifiedNotesSubheading: {
    color: '#E5E7EB',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 4,
  },
  unifiedNotesSubheadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  summaryNotesSubheadIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  summaryNotesCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  summaryNotesHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  summaryNotesTabChrome: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  summaryNotesTabChip: {
    padding: 6,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  summaryNotesTabChipActive: {
    backgroundColor: 'rgba(13, 148, 136, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(13, 148, 136, 0.4)',
  },
  summaryNotesSubheadLabelInline: {
    marginBottom: 0,
  },
  keyPointsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryInsightRow: {
    flexDirection: 'row',
    gap: 12,
  },
  summaryInsightCard: {
    flex: 1,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
    gap: 4,
  },
  summaryInsightValue: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
  },
  summaryInsightLabel: {
    color: '#9CA7B3',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  summaryBulletList: {
    gap: 10,
  },
  summaryBulletItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  summaryBulletDot: {
    width: 6,
    height: 6,
    marginTop: 6,
    borderRadius: 3,
    backgroundColor: '#0D9488',
  },
  summaryBulletText: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 14,
    lineHeight: 20,
  },
  summaryActionCheckbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#0D9488',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  summaryActionCheckboxChecked: {
    backgroundColor: '#0D9488',
  },
  summaryActionTextCompleted: {
    textDecorationLine: 'line-through',
    color: '#9CA7B3',
  },
  summaryActionContent: {
    flex: 1,
    gap: 4,
  },
  summaryActionOwner: {
    color: '#9CA7B3',
    fontSize: 13,
  },
  summaryNotesInput: {
    backgroundColor: 'transparent',
    borderRadius: 0,
    paddingVertical: 8,
    paddingHorizontal: 0,
    color: '#FFFFFF',
    fontSize: 14,
    textAlignVertical: 'top',
  },
  summaryNotesInputFocused: {
    backgroundColor: 'transparent',
  },
  summaryNotesInputEditing: {
    minHeight: 120,
    maxHeight: 280,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  notesEditButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(13, 148, 136, 0.2)',
  },
  notesEditButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0D9488',
  },
  notesReadOnlyText: {
    fontSize: 14,
    lineHeight: 22,
    color: '#D1D5DB',
    marginTop: 4,
  },
  notesEditActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  notesDoneButton: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    backgroundColor: '#0D9488',
  },
  notesDoneButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  notesCancelButton: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  notesCancelButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  summaryAINotesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  summaryNotesTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 8,
  },
  summaryNotesThumbsInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  summaryNotesImagesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  summaryNotesThumb: {
    width: 36,
    height: 36,
    borderRadius: 6,
  },
  summaryImagesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 8,
  },
  summaryImagesGridItem: {
    width: 80,
    height: 80,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  summaryChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  summaryChip: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#0D9488',
  },
  summaryChipText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  summaryTranscriptContainer: {
    paddingTop: 12,
    paddingBottom: 40,
    gap: 12,
  },
  summaryTranscriptCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 8,
  },
  summaryTranscriptCardAfkAccent: {
    borderLeftWidth: 2,
    borderLeftColor: 'rgba(13,148,136,0.7)',
  },
  afkMarkerStartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginVertical: 8,
    paddingHorizontal: 4,
  },
  afkMarkerEndRow: {
    marginVertical: 8,
    paddingHorizontal: 4,
    gap: 8,
  },
  afkMarkerEndLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  afkMarkerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  afkMarkerLabel: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  afkMarkerSummaryButton: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: 'rgba(13,148,136,0.85)',
  },
  afkMarkerSummaryButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  afkMarkerError: {
    color: '#FCA5A5',
    fontSize: 11,
  },
  afkFocusReset: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    marginBottom: 8,
  },
  afkFocusResetText: {
    color: '#D1D5DB',
    fontSize: 12,
    fontWeight: '600',
  },
  summaryTranscriptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  summaryTranscriptSpeaker: {
    color: '#F9FAFB',
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  summaryTranscriptTimestamp: {
    color: '#9CA7B3',
    fontSize: 12,
    fontWeight: '500',
  },
  summaryTranscriptText: {
    color: '#D1D5DB',
    fontSize: 15,
    lineHeight: 22,
  },
  summaryEmptyText: {
    color: '#9CA7B3',
    fontSize: 14,
    textAlign: 'center',
    marginVertical: 24,
  },
  summarySuggestionCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    padding: 16,
    marginBottom: 12,
    gap: 6,
  },
  summarySuggestionTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  summarySuggestionDescription: {
    color: '#D1D5DB',
    fontSize: 13,
    lineHeight: 19,
  },
  summarySuggestionMeta: {
    color: '#9CA7B3',
    fontSize: 12,
    fontWeight: '600',
  },
  summaryFactCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    padding: 16,
    marginBottom: 12,
    gap: 6,
  },
  summaryFactStatement: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  summaryFactVerdict: {
    color: '#0D9488',
    fontSize: 13,
    fontWeight: '600',
  },
  summaryFactExplanation: {
    color: '#D1D5DB',
    fontSize: 13,
    lineHeight: 18,
  },
  summaryFactConfidence: {
    color: '#9CA7B3',
    fontSize: 12,
  },
  summaryExplainCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    padding: 16,
    marginBottom: 12,
    gap: 6,
  },
  summaryExplainTopic: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  summaryExplainText: {
    color: '#D1D5DB',
    fontSize: 13,
    lineHeight: 18,
  },
  summaryExplainTakeawaysHeading: {
    color: '#F9FAFB',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 8,
    marginBottom: 4,
  },
  summaryExplainRelevance: {
    color: '#9CA7B3',
    fontSize: 12,
  },
  saveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    height: 40,
    minHeight: 40,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    marginRight: 8,
  },
  saveIndicatorFailed: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  saveIndicatorText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.8)',
  },
  saveIndicatorTextSaved: {
    fontSize: 12,
    color: '#0D9488',
  },
  saveIndicatorTextFailed: {
    fontSize: 12,
    color: '#FCA5A5',
  },
  saveIndicatorRetry: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    backgroundColor: 'rgba(239, 68, 68, 0.3)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.5)',
    borderRadius: 4,
  },
  saveIndicatorRetryText: {
    fontSize: 11,
    color: '#FCA5A5',
  },
  shareButton: {
    padding: 8,
    minWidth: 40,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: 'transparent',
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: .6,
    borderColor: '#f87171',
    backgroundColor: 'transparent',
    marginLeft: 12,
    marginTop: 20,
    gap: 6,
    justifyContent: 'center',
  },
  deleteButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#f87171',
  },
  deleteButtonDisabled: {
    opacity: 0.6,
  },
});