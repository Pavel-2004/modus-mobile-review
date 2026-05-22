import {
  explanationsToPersistentRows,
  meetingApi,
  PastMeetingCompactListItem,
  PastMeetingListItem,
  type MeetingNotesImageTranscriptItem,
} from '@/api/meetingApi';
import { GlobalHelpMenu } from '@/components/GlobalHelpMenu';
import { ShareMeetingSheet } from '@/components/ShareMeetingSheet';
import { showAppAlert } from '@/components/ui/AppAlert';
import { AppText } from '@/components/ui/AppText';
import { AppTextInput } from '@/components/ui/AppTextInput';
import { UnpromotedDraftsMenuButton } from '@/components/UnpromotedDraftsMenuButton';
import { useAuthContext } from '@/contexts/AuthContext';
import { useMeeting } from '@/contexts/MeetingContext';
import { useDateLocaleTag } from '@/hooks/useDateLocaleTag';
import { useTranslation } from '@/hooks/useTranslation';
import { useUserUiLanguageCode } from '@/hooks/useUserUiLanguageCode';
import { speakerDisplayLabel } from '@/utils/speakerDisplayLabel';
import {
  extractPastMeetingNotesFields,
  filterNonEmptySavedSuggestionRows,
  normalizeApiMeetingNotesImageTranscripts,
} from '@/utils/savedMeetingSuggestions';
import { buildPastMeetingTranslationPrefsQueryParam } from '@/utils/meetingSummaryTranslationPrefsStorage';
import { isUnsavedDraftEligibleForMainHomePastList } from '@/utils/savedMeetingAge';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { AudioLinesIcon } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Types for saved meeting data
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
  summary?: PastMeetingListItem['summary'];
  transcriptionRaw?: string;
  insightsCounts?: PastMeetingListItem['insights_counts'];
  durationSeconds?: number;
  isSavedMeeting?: boolean; // Flag to indicate unsaved/in-progress meeting
  meetingNotes?: string;
  meetingNotesImages?: string[];
  meetingNotesImageTranscripts?: MeetingNotesImageTranscriptItem[];
}

const PAST_SESSIONS_PAGE_SIZE = 30;

function filterMeetingsBySearch(meetings: SavedMeeting[], query: string): SavedMeeting[] {
  if (!query.trim()) {
    return meetings;
  }

  const lowercaseQuery = query.toLowerCase();

  return meetings.filter((meeting) => {
    if (meeting.name.toLowerCase().includes(lowercaseQuery)) {
      return true;
    }

    if (meeting.summary) {
      if (meeting.summary.title.toLowerCase().includes(lowercaseQuery)) {
        return true;
      }
      if (meeting.summary.overview?.toLowerCase().includes(lowercaseQuery)) {
        return true;
      }
      if (meeting.summary.key_points?.some((point) => point.toLowerCase().includes(lowercaseQuery))) {
        return true;
      }
      if (
        meeting.summary.action_items?.some(
          (item) =>
            item.action.toLowerCase().includes(lowercaseQuery) ||
            item.owner?.toLowerCase().includes(lowercaseQuery)
        )
      ) {
        return true;
      }
      if (meeting.summary.participants?.some((participant) => participant.toLowerCase().includes(lowercaseQuery))) {
        return true;
      }
    }

    if (meeting.contextName && meeting.contextName.toLowerCase().includes(lowercaseQuery)) {
      return true;
    }

    if (meeting.transcript && meeting.transcript.some((item) => item.text.toLowerCase().includes(lowercaseQuery))) {
      return true;
    }

    if (
      meeting.suggestions &&
      meeting.suggestions.some(
        (suggestion) =>
          suggestion.title.toLowerCase().includes(lowercaseQuery) ||
          suggestion.summary.toLowerCase().includes(lowercaseQuery)
      )
    ) {
      return true;
    }

    return false;
  });
}

/** Monday 00:00 local for the ISO week that contains `d` (same calendar day as `d`). */
function startOfIsoWeekMonday(d: Date): Date {
  const s = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = s.getDay();
  s.setDate(s.getDate() + (day === 0 ? -6 : 1 - day));
  return s;
}

function filterMeetingsByDate(meetings: SavedMeeting[], filter: string): SavedMeeting[] {
  if (filter === 'all') {
    return meetings;
  }

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfWeek = startOfIsoWeekMonday(today);
  const startOfNextWeek = new Date(startOfWeek);
  startOfNextWeek.setDate(startOfWeek.getDate() + 7);
  /** Start of current calendar month (local), not “last 30 days”. */
  const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  return meetings.filter((meeting) => {
    const meetingDate = new Date(meeting.date);

    switch (filter) {
      case 'today':
        return meetingDate >= today;
      case 'week':
        return meetingDate >= startOfWeek && meetingDate < startOfNextWeek;
      case 'month':
        return meetingDate >= startOfCurrentMonth;
      default:
        return true;
    }
  });
}

function mergePastChunks(prev: SavedMeeting[], chunk: SavedMeeting[]): SavedMeeting[] {
  const byId = new Map<string, SavedMeeting>();
  for (const m of prev) byId.set(m.id, m);
  for (const m of chunk) byId.set(m.id, m);
  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
}

/** One row per id, sorted newest-first. Saved/draft rows win on id collision so drafts stay visible if they share an id with a past summary. */
function mergeDedupePastAndSaved(past: SavedMeeting[], saved: SavedMeeting[]): SavedMeeting[] {
  const byId = new Map<string, SavedMeeting>();
  for (const m of past) {
    byId.set(m.id, m);
  }
  for (const m of saved) {
    byId.set(m.id, m);
  }
  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
}

export default function MeetingHistoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isListening } = useMeeting();
  const { user } = useAuthContext();
  const userUiLanguageCode = useUserUiLanguageCode();
  const { t } = useTranslation();
  const localeTag = useDateLocaleTag();
  const [pastMeetings, setPastMeetings] = useState<SavedMeeting[]>([]);
  const [savedMeetings, setSavedMeetings] = useState<SavedMeeting[]>([]);
  /** How many “pages” of PAST_SESSIONS_PAGE_SIZE rows to show from the filtered list (1 = first 30). */
  const [clientPage, setClientPage] = useState(1);
  const [loadingMorePast, setLoadingMorePast] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedMeeting, setSelectedMeeting] = useState<SavedMeeting | null>(null);
  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState('all');
  const [showMeetingRecap, setShowMeetingRecap] = useState(false);
  const [recapActiveTab, setRecapActiveTab] = useState<'summary' | 'transcript' | 'suggestions' | 'factChecks' | 'explains'>('summary');
  const [meetingDetailLoading, setMeetingDetailLoading] = useState(false);
  const [meetingError, setMeetingError] = useState<string | null>(null);
  const [deletingMeetingId, setDeletingMeetingId] = useState<string | null>(null);
  const [pagination, setPagination] = useState<{
    total: number;
    page: number;
    limit: number;
    pages: number;
    has_next: boolean;
  } | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);

  const pastMeetingsListRef = useRef<View>(null);
  const meetingSummaryRef = useRef<View>(null);
  const meetingSummaryButtonRef = useRef<View>(null)
  const meetingShareButtonRef = useRef<View>(null)
  const lastMeetingErrorAlertRef = useRef<string | null>(null);

  const { height } = useWindowDimensions();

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

      // Strip "Speaker N:" prefix so preview matches utterance only (same as bracket format).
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
        speakerLabel: t('meeting.speakerNumber', { n: index % 2 === 0 ? 1 : 2 }),
      } as any;
    });
  }, [t]);

  const formatCountLabel = (count: number, singular: string, plural?: string) =>
    `${count} ${count === 1 ? singular : (plural ?? `${singular}s`)}`;

  /** Map GET /past-meetings/v2 compact row → list card shape; full data loads on meeting-details via getPastMeeting. */
  const mapPastMeetingCompactToSavedMeeting = useCallback((row: PastMeetingCompactListItem): SavedMeeting => {
    const title = row.title?.trim() || 'Meeting';
    const createdAt = row.createdAt || new Date().toISOString();
    const overview = row.summaryOverviewPreview?.trim() || '';

    return {
      id: row.id,
      name: title,
      date: createdAt,
      context: '',
      contextName: '',
      transcript: [],
      suggestions: [],
      factChecks: [],
      explains: [],
      summary: {
        title,
        overview,
        key_points: [],
        action_items: [],
        participants: [],
        generated_at: createdAt,
      },
      transcriptionRaw: undefined,
      insightsCounts: undefined,
      durationSeconds: undefined,
      meetingNotes: undefined,
      meetingNotesImages: undefined,
      meetingNotesImageTranscripts: undefined,
    };
  }, []);

  // Map saved meeting from API response (unsaved/in-progress meetings)
  const mapSavedMeetingToSavedMeeting = useCallback((savedMeeting: any): SavedMeeting => {
    const exSaved = extractPastMeetingNotesFields(savedMeeting);
    const createdAt = savedMeeting.createdAt || new Date().toISOString();
    const transcript = parseTranscription(savedMeeting.transcription || '', createdAt);

    const mergedSavedExplanationRows = explanationsToPersistentRows(
      (savedMeeting.explanations || []).map((e: any) => ({
        concept: e.topic,
        explanation: e.explanation,
        relevance: e.context_relevance,
        ...(Array.isArray(e.key_takeaways) && e.key_takeaways.length > 0
          ? { key_takeaways: e.key_takeaways }
          : {}),
      }))
    );

    return {
      id: savedMeeting.id,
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
      summary: undefined, // Saved meetings don't have summaries
      transcriptionRaw: savedMeeting.transcription,
      insightsCounts: {
        ...(savedMeeting.insights_counts || {}),
        explanations: mergedSavedExplanationRows.length,
      },
      durationSeconds: savedMeeting.duration_seconds,
      isSavedMeeting: true, // Mark as unsaved/in-progress meeting
      meetingNotes: exSaved.meetingNotes,
      meetingNotesImages: exSaved.meetingNotesImages,
      meetingNotesImageTranscripts: normalizeApiMeetingNotesImageTranscripts(exSaved.transcriptsRaw),
    };
  }, [parseTranscription]);

  const loadMeetings = useCallback(async () => {
    try {
      setLoading(true);
      setMeetingError(null);

      const translationPrefs = await buildPastMeetingTranslationPrefsQueryParam();
      const [pastOutcome, savedOutcome] = await Promise.allSettled([
        meetingApi.getPastMeetings(1, PAST_SESSIONS_PAGE_SIZE, { translationPrefs }),
        meetingApi.getSavedMeetings(),
      ]);

      if (pastOutcome.status === 'fulfilled') {
        const response = pastOutcome.value;
        const mappedMeetings = response.meetings.map(mapPastMeetingCompactToSavedMeeting);
        mappedMeetings.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        setPastMeetings(mappedMeetings);
        setPagination(response.pagination);
      } else {
        console.error('❌ Error loading past meetings:', pastOutcome.reason);
        setPastMeetings([]);
        setPagination(null);
      }

      if (savedOutcome.status === 'fulfilled') {
        const savedResponse = savedOutcome.value;
        const rawSaved = savedResponse.meetings || [];
        const mainListSaved = rawSaved.filter((m: { createdAt?: string }) =>
          isUnsavedDraftEligibleForMainHomePastList(m?.createdAt)
        );
        const mappedSavedMeetings = mainListSaved.map(mapSavedMeetingToSavedMeeting);
        mappedSavedMeetings.sort((a: SavedMeeting, b: SavedMeeting) => new Date(b.date).getTime() - new Date(a.date).getTime());
        setSavedMeetings(mappedSavedMeetings);
      } else {
        console.error('❌ Error loading saved meetings:', savedOutcome.reason);
        setSavedMeetings([]);
      }

      setClientPage(1);

      if (pastOutcome.status === 'rejected' && savedOutcome.status === 'rejected') {
        const err = pastOutcome.reason;
        setMeetingError(err instanceof Error ? err.message : 'Failed to load meetings');
      }
    } catch (error) {
      console.error('❌ Error loading meetings:', error);
      setMeetingError(error instanceof Error ? error.message : 'Failed to load meetings');
      setPastMeetings([]);
      setSavedMeetings([]);
      setPagination(null);
    } finally {
      setLoading(false);
    }
  }, [mapPastMeetingCompactToSavedMeeting, mapSavedMeetingToSavedMeeting]);

  const loadMorePastMeetings = useCallback(async () => {
    if (loadingMorePast || !pagination?.has_next) return;
    const nextPage = pagination.page + 1;
    setLoadingMorePast(true);
    try {
      const translationPrefs = await buildPastMeetingTranslationPrefsQueryParam();
      const response = await meetingApi.getPastMeetings(nextPage, PAST_SESSIONS_PAGE_SIZE, {
        translationPrefs,
      });
      const mapped = response.meetings.map(mapPastMeetingCompactToSavedMeeting);
      setPastMeetings((prev) => mergePastChunks(prev, mapped));
      setPagination(response.pagination);
    } catch (error) {
      console.error('❌ Error loading more past meetings:', error);
    } finally {
      setLoadingMorePast(false);
    }
  }, [loadingMorePast, pagination, mapPastMeetingCompactToSavedMeeting]);

  /** Fetch past API pages until filtered list can fill the next client “page” (avoids 30→+3 then 60). */
  const ensurePastBufferForNextClientPage = useCallback(async () => {
    if (selectedFilter !== 'all' || searchQuery.trim()) {
      return;
    }
    const nextCap = (clientPage + 1) * PAST_SESSIONS_PAGE_SIZE;
    let pag = pagination;
    let past = pastMeetings;
    if (!pag?.has_next) return;

    while (pag.has_next) {
      const mergedAll = mergeDedupePastAndSaved(past, savedMeetings);
      const filteredLen = filterMeetingsBySearch(
        filterMeetingsByDate(mergedAll, selectedFilter),
        searchQuery
      ).length;
      if (filteredLen >= nextCap) break;
      const nextPage = pag.page + 1;
      const translationPrefs = await buildPastMeetingTranslationPrefsQueryParam();
      const response = await meetingApi.getPastMeetings(nextPage, PAST_SESSIONS_PAGE_SIZE, {
        translationPrefs,
      });
      const mapped = response.meetings.map(mapPastMeetingCompactToSavedMeeting);
      past = mergePastChunks(past, mapped);
      pag = response.pagination;
    }
    setPastMeetings(past);
    setPagination(pag);
  }, [
    clientPage,
    pastMeetings,
    savedMeetings,
    pagination,
    selectedFilter,
    searchQuery,
    mapPastMeetingCompactToSavedMeeting,
  ]);

  useFocusEffect(
    useCallback(() => {
      console.log('📱 History screen focused, loading meetings...');
      loadMeetings();
    }, [loadMeetings])
  );

  // Show meeting error as alert (Try again / Cancel) instead of inline banner
  useEffect(() => {
    if (!meetingError) {
      lastMeetingErrorAlertRef.current = null;
      return;
    }
    if (lastMeetingErrorAlertRef.current === meetingError) return;
    lastMeetingErrorAlertRef.current = meetingError;
    showAppAlert(
      t('common.error'),
      meetingError,
      [
        { text: t('common.retry'), onPress: loadMeetings },
        { text: t('common.cancel'), style: 'cancel' },
      ],
      {
        icon: <Ionicons name="warning-outline" size={44} color="#FFFFFF" />,
      }
    );
  }, [meetingError]);

  const handleShowMore = useCallback(
    async (meetingId: string) => {
      // Check if this is a saved meeting (unsaved/in-progress)
      const savedMeeting = savedMeetings.find(m => m.id === meetingId);
      if (savedMeeting) {
        if (isListening) {
          showAppAlert(
            t('alerts.alreadyListening'),
            t('alerts.pauseCurrentMeeting'),
            [{ text: t('common.continue') }],
            { icon: <AudioLinesIcon size={44} color="#FFFFFF" /> }
          );
          console.log('Already listening, skipping saved meeting resume');
          return;
        }
        router.push(`/meeting-details?id=${meetingId}&saved=1` as any);
        return;
      }
      
      // For past meetings, show recap as usual
      setSelectedMeetingId(meetingId);
      setShowMeetingRecap(true);
      setRecapActiveTab('summary');
      setSelectedMeeting(null);
      setMeetingError(null);
      // Navigate to meeting details screen
      router.push(`/meeting-details?id=${meetingId}` as any);
      //await fetchMeetingDetail(meetingId);
    },
    [savedMeetings, router, isListening],
  );

  const handleShareMeetingSubmit = useCallback(
    async (email: string, recipientName?: string, emailTemplateLocale?: 'en' | 'es' | 'fr') => {
      if (!selectedMeetingId) {
        throw new Error('Missing meeting');
      }
      const response = await meetingApi.shareMeeting(selectedMeetingId, email, recipientName, emailTemplateLocale);
      return response.message || 'Meeting summary shared successfully';
    },
    [selectedMeetingId]
  );

  const recapSummary = useMemo(() => selectedMeeting?.summary, [selectedMeeting]);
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
        const speakerLabel = speakerDisplayLabel(t, item.speaker, item.speakerLabel);
        const timestamp = item.timestamp
          ? new Date(item.timestamp).toLocaleTimeString(localeTag, { hour: '2-digit', minute: '2-digit' })
          : '';
        return `${timestamp ? `[${timestamp}] ` : ''}${speakerLabel}: ${item.text}`;
      });
    }
    return [];
  }, [selectedMeeting, t, localeTag]);
  const recapInsights = selectedMeeting?.insightsCounts;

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
      paddingBottom: Math.max(insets.bottom, 24) + 48,
    }),
    [insets.bottom]
  );

  // Group meetings by day
  const groupMeetingsByDay = (meetings: SavedMeeting[]) => {
    const groups: { [key: string]: SavedMeeting[] } = {};
    
    meetings.forEach(meeting => {
      const meetingDate = new Date(meeting.date);
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      
      let dayKey: string;
      let dayLabel: string;
      
      // Check if it's today
      if (meetingDate.toDateString() === today.toDateString()) {
        dayKey = 'today';
        dayLabel = t('recentSessions.dayHeaderToday', {
          date: meetingDate.toLocaleDateString(localeTag, { month: 'short', day: 'numeric' }),
        });
      }
      // Check if it's yesterday
      else if (meetingDate.toDateString() === yesterday.toDateString()) {
        dayKey = 'yesterday';
        dayLabel = t('recentSessions.dayHeaderYesterday', {
          date: meetingDate.toLocaleDateString(localeTag, { month: 'short', day: 'numeric' }),
        });
      }
      // For other days, use the full date
      else {
        dayKey = meetingDate.toDateString();
        dayLabel = meetingDate.toLocaleDateString(localeTag, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        });
      }
      
      if (!groups[dayKey]) {
        groups[dayKey] = [];
      }
      groups[dayKey].push(meeting);
    });
    
    // Convert to array and sort by date
    return Object.entries(groups)
      .map(([dayKey, meetings]) => ({
        dayKey,
        dayLabel: groups[dayKey][0] ? (() => {
          const meetingDate = new Date(groups[dayKey][0].date);
          const today = new Date();
          const yesterday = new Date(today);
          yesterday.setDate(yesterday.getDate() - 1);
          
          if (meetingDate.toDateString() === today.toDateString()) {
            return t('recentSessions.dayHeaderToday', {
              date: meetingDate.toLocaleDateString(localeTag, { month: 'short', day: 'numeric' }),
            });
          } else if (meetingDate.toDateString() === yesterday.toDateString()) {
            return t('recentSessions.dayHeaderYesterday', {
              date: meetingDate.toLocaleDateString(localeTag, { month: 'short', day: 'numeric' }),
            });
          } else {
            return meetingDate.toLocaleDateString(localeTag, {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            });
          }
        })() : '',
        meetings
      }))
      .sort((a, b) => {
        // Sort by date, newest first
        const dateA = new Date(a.meetings[0].date);
        const dateB = new Date(b.meetings[0].date);
        return dateB.getTime() - dateA.getTime();
      });
  };

  const normalizeDurationSeconds = (rawSeconds?: number) => {
    if (!rawSeconds || rawSeconds <= 0) {
      return 0;
    }

    // Some historical payloads report duration in milliseconds instead of seconds.
    // If the value is unrealistically large (> 48h) assume it's milliseconds.
    if (rawSeconds > 60 * 60 * 48) {
      return Math.round(rawSeconds / 1000);
    }

    return rawSeconds;
  };

  const calculateMeetingDuration = (meeting: SavedMeeting) => {
    const normalizedSeconds = normalizeDurationSeconds(meeting.durationSeconds);

    if (normalizedSeconds > 0) {
      if (normalizedSeconds < 60) {
        return '<1m';
      }

      const totalMinutes = Math.floor(normalizedSeconds / 60);
      if (totalMinutes < 60) {
        return `${totalMinutes}m`;
      }
      const hours = Math.floor(totalMinutes / 60);
      const minutes = totalMinutes % 60;
      if (hours < 24) {
        return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
      }
      const days = Math.floor(hours / 24);
      const remainingHours = hours % 24;
      return remainingHours > 0 ? `${days}d ${remainingHours}h` : `${days}d`;
    }

    if (!meeting.transcript || meeting.transcript.length === 0) {
      return '0m';
    }

    const firstTranscript = meeting.transcript[0];
    const lastTranscript = meeting.transcript[meeting.transcript.length - 1];

    const startTime = new Date(firstTranscript.timestamp);
    const endTime = new Date(lastTranscript.timestamp);
    const durationMs = endTime.getTime() - startTime.getTime();
    const durationMinutes = Math.floor(durationMs / (1000 * 60));

    if (durationMinutes < 60) {
      return `${durationMinutes}m`;
    }

    const hours = Math.floor(durationMinutes / 60);
    const minutes = durationMinutes % 60;
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  };

  const getMeetingStartTime = (meeting: SavedMeeting) => {
    const timeOpts: Intl.DateTimeFormatOptions = {
      hour: 'numeric',
      minute: '2-digit',
    };
    if (localeTag.startsWith('en')) {
      timeOpts.hour12 = true;
    }
    if (meeting.summary?.generated_at) {
      return new Date(meeting.summary.generated_at).toLocaleTimeString(localeTag, timeOpts);
    }

    if (!meeting.transcript || meeting.transcript.length === 0) {
      return new Date(meeting.date).toLocaleTimeString(localeTag, timeOpts);
    }

    const firstTranscript = meeting.transcript[0];
    return new Date(firstTranscript.timestamp).toLocaleTimeString(localeTag, timeOpts);
  };

  const allMeetings = useMemo(() => {
    return mergeDedupePastAndSaved(pastMeetings, savedMeetings);
  }, [pastMeetings, savedMeetings]);

  const filteredMeetings = useMemo(() => {
    return filterMeetingsBySearch(
      filterMeetingsByDate(allMeetings, selectedFilter),
      searchQuery
    );
  }, [allMeetings, selectedFilter, searchQuery]);

  /** First N rows of the filtered list: N = clientPage × page size (slice caps at length). */
  const displayedMeetings = useMemo(() => {
    return filteredMeetings.slice(0, clientPage * PAST_SESSIONS_PAGE_SIZE);
  }, [filteredMeetings, clientPage]);

  /** When filter is All + no search, denominator uses API past total + saved minus overlap with loaded past. */
  const paginationListTotal = useMemo(() => {
    if (selectedFilter !== 'all' || searchQuery.trim()) {
      return null;
    }
    if (pagination?.total == null) {
      return null;
    }
    const overlapLoaded = savedMeetings.filter((s) =>
      pastMeetings.some((p) => p.id === s.id)
    ).length;
    return pagination.total + savedMeetings.length - overlapLoaded;
  }, [selectedFilter, searchQuery, pagination?.total, savedMeetings, pastMeetings]);

  const listFooterCounts = useMemo(() => {
    const shown = displayedMeetings.length;
    const loadedMatching = filteredMeetings.length;
    const total =
      paginationListTotal != null
        ? Math.max(paginationListTotal, loadedMatching)
        : loadedMatching;
    return { shown, total };
  }, [displayedMeetings.length, filteredMeetings.length, paginationListTotal, pagination?.total]);

  const showLoadMoreFooter = useMemo(() => {
    if (filteredMeetings.length === 0) {
      return false;
    }
    const cap = clientPage * PAST_SESSIONS_PAGE_SIZE;
    const moreClient = cap < filteredMeetings.length;
    const canLoadServer =
      pagination?.has_next === true &&
      cap >= filteredMeetings.length &&
      filteredMeetings.length >= PAST_SESSIONS_PAGE_SIZE;
    if (filteredMeetings.length < PAST_SESSIONS_PAGE_SIZE && !pagination?.has_next) {
      return false;
    }
    return moreClient || canLoadServer;
  }, [filteredMeetings.length, clientPage, pagination?.has_next]);

  const handleLoadMoreSessions = useCallback(async () => {
    const cap = clientPage * PAST_SESSIONS_PAGE_SIZE;
    const nextCap = (clientPage + 1) * PAST_SESSIONS_PAGE_SIZE;
    if (cap < filteredMeetings.length) {
      if (
        filteredMeetings.length < nextCap &&
        pagination?.has_next &&
        filteredMeetings.length >= PAST_SESSIONS_PAGE_SIZE &&
        selectedFilter === 'all' &&
        !searchQuery.trim()
      ) {
        setLoadingMorePast(true);
        try {
          await ensurePastBufferForNextClientPage();
        } finally {
          setLoadingMorePast(false);
        }
      }
      setClientPage((p) => p + 1);
      return;
    }
    if (pagination?.has_next && filteredMeetings.length >= PAST_SESSIONS_PAGE_SIZE) {
      await loadMorePastMeetings();
    }
  }, [
    clientPage,
    filteredMeetings.length,
    pagination?.has_next,
    loadMorePastMeetings,
    ensurePastBufferForNextClientPage,
    selectedFilter,
    searchQuery,
  ]);

  useEffect(() => {
    setClientPage(1);
  }, [searchQuery, selectedFilter]);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <View style={styles.loadingContent}>
          <ActivityIndicator size="large" color="#0D9488" />
          <AppText style={styles.loadingText}>{t('common.loading')}</AppText>
        </View>
        <GlobalHelpMenu />
      </View>
    );
  }

  return (
    <View style={styles.container}>
        {/* Header */}
        <View style={[styles.header]}>
          <View style={styles.headerContent}>
            <View style={styles.headerLeft}>
              <AppText style={styles.headerTitle} numberOfLines={1}>
                {t('recentSessions.recentSessions')}
              </AppText>
            </View>
          </View>
        </View>

            {/* Search Box */}
            <View style={styles.searchContainer}
             ref={pastMeetingsListRef}
             >
              
              {/* Search + Filters */}
              <View style={styles.searchColumn}>
                {/* Search Input */}
                <View style={styles.searchInputWrapper}>
                  <Ionicons name="search" size={16} color="#B0B0B0" />
                  <AppTextInput
                    style={styles.searchInput}
                    placeholder={t('recentSessions.searchPlaceholder')}
                    placeholderTextColor="#7A7A7A"
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                  />
                </View>

                {/* Filter Pills */}
                <View style={styles.filterPills}>
                  {[
                    { key: 'all', label: t('recentSessions.all') },
                    { key: 'today', label: t('recentSessions.today') },
                    { key: 'week', label: t('recentSessions.week') },
                    { key: 'month', label: t('recentSessions.month') },
                  ].map(({ key, label }) => {
                    const active = selectedFilter === key;

                    return (
                      <TouchableOpacity
                        key={key}
                        onPress={() => setSelectedFilter(key)}
                        style={[
                          styles.filterPill,
                          active && styles.filterPillActive,
                        ]}
                      >
                        <AppText
                          numberOfLines={1}
                          style={[
                            styles.filterPillText,
                            active && styles.filterPillTextActive,
                          ]}
                        >
                          {label}
                        </AppText>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
              
            </View>

        <UnpromotedDraftsMenuButton
          onSelectDraftId={handleShowMore}
          onDraftDeleted={loadMeetings}
        />

        {/* Meeting List */}
        {allMeetings.length === 0 ? (
          <View style={[styles.emptyStateWrapper, { minHeight: height * 0.45 - 24 }]}>
            <Ionicons name="folder-open-outline" size={32} color="#D2D2D2" />
            <AppText style={styles.emptyStateTitle}>{t('recentSessions.noSessionsFound')}</AppText>
            <AppText style={styles.emptyStateSubtitle}>
              {t('recentSessions.startFirstConversation')}
            </AppText>
          </View>
        ) : filteredMeetings.length === 0 ? (
          <View style={[styles.emptyStateWrapper, { minHeight: height * 0.45 - 24 }]}>
            <Ionicons name="search-outline" size={32} color="#D2D2D2" />
            <AppText style={styles.emptyStateTitle}>{t('recentSessions.noMeetingsFound')}</AppText>
            <AppText style={styles.emptyStateSubtitle}>
              {t('recentSessions.tryAdjustingFilters')}
            </AppText>
          </View>
        ) : (
          <ScrollView
            style={styles.listContainer}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 40 }}
          >
            {displayedMeetings.map((meeting) => {
              const meetingDate = meeting.date ? new Date(meeting.date) : new Date();
              const formattedDate = meetingDate.toLocaleDateString(localeTag, {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              });
              const formattedTime = getMeetingStartTime(meeting);

              return (
                <TouchableOpacity
                  key={meeting.id}
                  style={styles.sessionCard}
                  onPress={() => handleShowMore(meeting.id)}
                  activeOpacity={0.85}
                >
                  <AppText style={styles.sessionDate}>
                    {formattedDate} – {formattedTime}
                  </AppText>

                  <AppText style={styles.sessionTitle} numberOfLines={1}>
                    {meeting.name && meeting.name !== 'Unsaved Meeting'
                      ? meeting.name
                      : t('meeting.meetingSession')}
                  </AppText>

                  {(() => {
                    const fromTranscript = meeting.transcript?.[0]?.text?.trim();
                    const fromOverview = meeting.summary?.overview?.trim();
                    const preview = fromTranscript || fromOverview;
                    if (!preview) return null;
                    return (
                      <AppText style={styles.sessionPreview} numberOfLines={2}>
                        {preview}
                      </AppText>
                    );
                  })()}

                  {meeting.isSavedMeeting && (
                    <View style={styles.inProgressBadge}>
                      <Ionicons name="save-outline" size={12} color="#FBBF24" />
                      <AppText style={styles.inProgressText}>{t('meeting.unsavedMeeting')}</AppText>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
            {showLoadMoreFooter && (
              <View style={styles.pastSessionsLoadMoreFooter}>
                <AppText style={styles.pastSessionsLoadMoreMeta}>
                  {t('recentSessions.showingOf', { shown: listFooterCounts.shown, total: listFooterCounts.total })}
                  {pagination?.has_next ? ` · ${t('recentSessions.moreAvailable')}` : ''}
                </AppText>
                <TouchableOpacity
                  style={[styles.filterPill, styles.pastSessionsLoadMoreButton]}
                  onPress={handleLoadMoreSessions}
                  disabled={loadingMorePast}
                  activeOpacity={0.85}
                >
                  {loadingMorePast ? (
                    <ActivityIndicator size="small" color="#E3E0E1" />
                  ) : (
                    <AppText style={styles.filterPillText}>{t('recentSessions.loadMore')}</AppText>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        )}

      <ShareMeetingSheet
        visible={showShareModal}
        onClose={() => setShowShareModal(false)}
        userEmail={user?.email}
        defaultEmailTemplateLocale={userUiLanguageCode}
        onShare={handleShareMeetingSubmit}
      />
        <GlobalHelpMenu />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A0A0A',
    paddingTop: 20,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#0A0A0A',
  },
  loadingContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#fff',
    fontSize: 16,
    marginTop: 16,
  },
  header: {
    paddingTop: 60,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  headerWithBanner: {
    paddingTop: 16,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    flex: 1,
    minWidth: 0,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchContainer: {
    marginHorizontal: 16,
    marginBottom: 16,
    gap: 10,
  },
  searchTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  searchColumn: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 12,
  },
  filtersButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 20,
    gap: 6,
  },
  filtersButtonText: {
    fontSize: 14,
    color: '#ffffff',
    fontWeight: '500',
  },
  searchInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 14,
    gap: 8,
    width: '100%',
    minHeight: 50,
    backgroundColor: '#1C1C1C',
    borderRadius: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#ffffff',
    paddingVertical: Platform.OS === 'android' ? 4 : 0,
    textAlignVertical: Platform.OS === 'android' ? 'center' : 'auto',
    paddingHorizontal: 0,
    margin: 0,
    height: '100%',
  },
  filtersDropdown: {
    position: 'absolute',
    top: 208,
    left: 13,
    right: 13,
    backgroundColor: '#1A1B1D',
    elevation: 10, // elevation for Android
    shadowColor: '#000000',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 12,
    padding: 8,
    zIndex: 1000,
    shadowOpacity: 0.5,
    shadowRadius: 8,
  },
  filterOption: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  filterOptionSelected: {
    backgroundColor: 'rgba(123, 196, 127, 0.2)',
  },
  filterOptionText: {
    fontSize: 14,
    color: '#ffffff',
  },
  filterOptionTextSelected: {
    color: '#0D9488',
    fontWeight: '500',
  },
  // Meeting Recap Screen Styles (copied from main page)
  meetingRecapScreen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#1A1B1D',
    zIndex: 1000,
  },
  contextScreenHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  contextBackButton: {
    padding: 8,
  },
  contextScreenTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#ffffff',
    flex: 1,
    textAlign: 'center',
  },
  headerSpacer: {
    width: 40,
  },
  recapHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  recapHeaderActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 16,
    gap: 4,
  },
  recapHeaderActionButtonPrimary: {
    backgroundColor: '#0D9488',
  },
  recapHeaderActionButtonText: {
    fontSize: 12,
    color: '#ffffff',
    fontWeight: '500',
  },
  recapHeaderActionButtonTextPrimary: {
    color: '#000000',
  },
  recapHeaderActionButtonTextDanger: {
    color: '#ef4444',
  },
  recapContent: {
    flex: 1,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  recapTabScrollContainer: {
    marginBottom: 16,
  },
  recapTabScrollContent: {
    paddingHorizontal: 4,
  },
  recapTabButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    marginRight: 8,
  },
  recapActiveTabButton: {
    borderBottomWidth: 2,
    borderBottomColor: 'rgba(93, 142, 241, 0.85)',
  },
  recapTabButtonText: {
    fontSize: 14,
    color: '#9ca3af',
    fontWeight: '500',
  },
  recapActiveTabButtonText: {
    color: '#ffffff',
  },
  tabContent: {
    flex: 1,
  },
  recapTabContent: {
    flex: 1,
    minHeight: 300,
  },
  recapTranscriptContainer: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    padding: 13,
    gap: 8,
    width: 351,
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 8,
    alignSelf: 'center',
  },
  recapTranscriptScrollView: {
    flex: 1,
    width: '100%',
  },
  recapTranscriptScrollContainer: {
    paddingBottom: 10,
  },
  recapTranscriptItem: {
    flexDirection: 'column',
    padding: 11,
    width: 325,
    minHeight: 60,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 20,
    marginBottom: 8,
    alignSelf: 'center',
  },
  recapTranscriptHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  recapTranscriptSpeaker: {
    fontSize: 12,
    fontWeight: '600',
    color: '#ffffff',
  },
  recapTranscriptTimestamp: {
    fontSize: 12,
    color: '#9ca3af',
  },
  recapTranscriptText: {
    fontSize: 14,
    color: '#ffffff',
    lineHeight: 20,
  },
  recapScrollView: {
    flex: 1,
    maxHeight: 400,
  },
  recapScrollViewContainer: {
    paddingBottom: 16,
  },
  recapSuggestionCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 20,
    padding: 13,
    marginBottom: 8,
    marginHorizontal: 4,
  },
  recapSuggestionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 8,
  },
  recapSuggestionContent: {
    fontSize: 14,
    color: '#d1d5db',
    lineHeight: 20,
  },
  recapFactCheckCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 20,
    padding: 13,
    marginBottom: 8,
    marginHorizontal: 4,
  },
  recapFactCheckStatement: {
    marginBottom: 12,
  },
  recapFactCheckTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 8,
  },
  recapFactCheckContent: {
    fontSize: 14,
    color: '#d1d5db',
    lineHeight: 20,
    marginBottom: 4,
  },
  recapFactCheckStatus: {
    fontSize: 12,
    color: '#9ca3af',
    fontWeight: '500',
  },
  recapExplanationCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 20,
    padding: 13,
    marginBottom: 8,
    marginHorizontal: 4,
  },
  recapExplanationItem: {
    marginBottom: 12,
  },
  recapExplanationTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 8,
  },
  recapExplanationContent: {
    fontSize: 14,
    color: '#d1d5db',
    lineHeight: 20,
  },
  noContentText: {
    fontSize: 16,
    color: '#9ca3af',
    textAlign: 'center',
    marginTop: 40,
  },
  headerLogo: {
    width: 120,
    height: 40,
  },
  meetingCountContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 20,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  meetingCountText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  meetingCardContextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    marginBottom: 4,
  },
  meetingCardContext: {
    fontSize: 13,
    color: '#0D9488',
    fontWeight: '500',
  },
  meetingCardPreview: {
    fontSize: 13,
    color: '#9ca3af',
    lineHeight: 18,
    marginTop: 4,
    marginBottom: 8,
  },
  listContainer: {
    paddingHorizontal: 16,
  },
  pastSessionsLoadMoreFooter: {
    marginTop: 8,
    marginBottom: 16,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 10,
  },
  pastSessionsLoadMoreMeta: {
    fontSize: 13,
    color: '#9ca3af',
  },
  pastSessionsLoadMoreButton: {
    flex: 0,
    marginRight: 0,
    minWidth: 160,
  },
  dayGroupContainer: {
    marginBottom: 24,
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  dayHeaderDate: {
    fontSize: 16,
    fontWeight: '600',
    color: '#d1d5db',
    flex: 1,
  },
  dayHeaderDashes: {
    fontSize: 16,
    color: '#9ca3af',
    marginHorizontal: 8,
  },
  dayHeaderCount: {
    fontSize: 16,
    fontWeight: '400',
    color: '#9ca3af',
  },
  dayContainer: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 20,
    padding: 13,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 8,
    marginHorizontal: 16,
  },

  meetingCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
    flexWrap: 'wrap',
  },
  meetingCardDatePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 20,
  },
  meetingCardDateText: {
    fontSize: 13,
    color: '#d1d5db',
    fontWeight: '500',
  },
  meetingCardDurationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 20,
  },
  meetingCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  meetingCardContent: {
    flexDirection: 'column',
    gap: 5,
  },
  meetingCardLeftColumn: {
    width: 80,
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
  },
  meetingCardTime: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
    textAlign: 'left',
  },
  meetingCardDuration: {
    fontSize: 12,
    color: '#9ca3af',
    textAlign: 'center'
  },
  meetingCardRightColumn: {
    flex: 1,
  },
  meetingCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  meetingCardTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 8,
  },
  meetingCardTitleStack: {
    flexDirection: 'column',
    flex: 1,
    minWidth: 0,
    alignSelf: 'flex-start',
  },
  meetingCardTitle: {
    fontSize: 16,
    fontWeight: '500',
    color: '#ffffff',
    flex: 1,
    flexShrink: 1,
    flexWrap: 'wrap',
  },
  continueButtonActive: {
    backgroundColor: 'rgba(123, 196, 127, 0.12)',
    borderColor: '#0D9488',
    borderWidth: 1,
  },
  continueButtonTextActive: {
    color: '#0D9488',
    fontWeight: '600',
  },
  unsavedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(251, 191, 36, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,  
    borderRadius: 20,   
    gap: 4,
    alignSelf: 'flex-start', 
  },
  unsavedBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#fbbf24',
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
    gap: 6,
    justifyContent: 'center',
  },
  meetingCardStats: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 8,
  },
  meetingCardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statText: {
    fontSize: 12,
    color: '#9ca3af',
  },
  showMoreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 8,
    gap: 4,
  },
  showMoreButtonText: {
    fontSize: 12,
    color: '#9ca3af',
    fontWeight: '500',
  },
  deleteButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#f87171',
  },
  deleteButtonDisabled: {
    opacity: 0.6,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyStateTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
    marginTop: 8,
    fontFamily: 'Outfit-Medium',
  },
  
  emptyStateSubtitle: {
    color: '#EBF4F6',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 300,
  },
  emptyText: {
    fontSize: 16,
    color: '#9ca3af',
    textAlign: 'center',
    paddingVertical: 40,
  },
  // Modal Styles
  modalContainer: {
    flex: 1,
    backgroundColor: '#0E0E0E',
    overflow: 'hidden',  
  },
  modalHeader: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    marginRight: 16,
  },
  modalHeaderContent: {
    flex: 1,
    marginRight: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 4,
  },
  modalDate: {
    fontSize: 14,
    color: '#9ca3af',
    marginLeft: 6,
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
    gap: 8,
  },
  modalContent: {
    flex: 1,
    backgroundColor: '#0E0E0F',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  // Transcript Styles
  transcriptContainer: {
    padding: 20,
  },
  transcriptItem: {
    marginBottom: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#374151',
  },
  speakerLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0D9488',
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  transcriptText: {
    fontSize: 16,
    lineHeight: 24,
    color: '#f9fafb',
  },
  // Suggestions Styles
  suggestionsContainer: {
    padding: 20,
  },
  suggestionCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    marginHorizontal: 4,
  },
  suggestionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 6,
  },
  suggestionSummary: {
    fontSize: 13,
    color: '#d1d5db',
    lineHeight: 18,
    marginBottom: 0,
  },
  suggestionPriority: {
    fontSize: 12,
    color: '#9ca3af',
    textTransform: 'uppercase',
  },
  // Fact Check Styles
  factChecksContainer: {
    padding: 20,
  },
  factCheckCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    marginHorizontal: 4,
  },
  factCheckTime: {
    fontSize: 12,
    color: '#9ca3af',
    marginBottom: 8,
  },
  factCheckAssessment: {
    fontSize: 14,
    color: '#ffffff',
    marginBottom: 6,
    lineHeight: 18,
    fontWeight: '600',
  },
  statementItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#374151',
  },
  statementText: {
    flex: 1,
    fontSize: 13,
    color: '#d1d5db',
    lineHeight: 18,
  },
  // Explains Styles
  explainsContainer: {
    padding: 20,
  },
  explainCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    marginHorizontal: 4,
  },
  explainTime: {
    fontSize: 12,
    color: '#9ca3af',
    marginBottom: 8,
  },
  explainSummary: {
    fontSize: 14,
    color: '#ffffff',
    marginBottom: 6,
    lineHeight: 18,
    fontWeight: '600',
  },
  explanationItem: {
    marginBottom: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#374151',
  },
  explanationConcept: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 6,
  },
  explanationText: {
    fontSize: 13,
    color: '#d1d5db',
    lineHeight: 18,
  },
  continueMeetingContainer: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#374151',
  },
  continueMeetingButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(123, 196, 127, 0.9)',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 48,
    gap: 8,
  },
  continueMeetingButtonText: {
    color: '#1a1a18',
    fontSize: 16,
    fontWeight: '600',
  },
  // Confirmation Modal Styles
  summaryModalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 8,
    textAlign: 'center',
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
  summaryContinueButtonText: {
    color: '#D7E9ED',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: 'Outfit-SemiBold',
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
  summarySectionGroup: {
    gap: 18,
    paddingBottom: 24,
  },
  summarySectionCard: {
    borderRadius: 18,
    borderWidth: .4,
    borderColor: '#2D3339',
    backgroundColor: '#0E0E0E',
    padding: 16,
    gap: 10,
  },
  summarySectionHeading: {
    color: '#E5E7EB',
    fontSize: 15,
    fontWeight: '700',
  },
  summarySectionBody: {
    color: '#D1D5DB',
    fontSize: 14,
    lineHeight: 20,
  },
  summaryInsightRow: {
    flexDirection: 'row',
    gap: 12,
  },
  summaryInsightCard: {
    flex: 1,
    borderRadius: 16,
    backgroundColor: '#1C1919',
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
    color: '#EBF4F6',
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
    color: '#D1D5DB',
    fontSize: 14,
    lineHeight: 20,
  },
  summaryActionContent: {
    flex: 1,
    gap: 4,
  },
  summaryActionOwner: {
    color: '#9CA7B3',
    fontSize: 13,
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
  currentTranscriptText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#ffffff',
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
  summaryExplainRelevance: {
    color: '#9CA7B3',
    fontSize: 12,
  },
  meetingErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 20,
    marginBottom: 16,
    padding: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(248, 113, 113, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.25)',
  },
  meetingErrorText: {
    flex: 1,
    color: '#fca5a5',
    fontSize: 13,
    lineHeight: 18,
  },
  meetingErrorRetry: {
    color: '#f87171',
    fontSize: 13,
    fontWeight: '600',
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
  headerTitle: {
    fontSize: 32,
    fontFamily: 'Outfit-SemiBold',
    color: '#ffffff',
    lineHeight: 40,
    letterSpacing: 0,
  },
  filterPills: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },  
  
  filterPill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 0,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 4,
    backgroundColor: '#1C1C1C',
    /** Spacing comes from `filterPills` `gap: 8` only — extra marginRight inset the row (e.g. “Month” vs search / drafts). */
  },
  
  filterPillActive: {
    backgroundColor: '#EBF4F6',
  },
  
  filterPillText: {
    fontSize: 14,
    color: '#E3E0E1',
    fontWeight: '500',
  },
  
  filterPillTextActive: {
    color: '#4892A7',
    fontWeight: '600',
  },
  sessionCard: {
    backgroundColor: '#0E0E0F',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  
  sessionDate: {
    fontSize: 12,
    color: '#9CA3AF',
    marginBottom: 6,
  },
  
  sessionTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  
  sessionPreview: {
    fontSize: 13,
    color: '#B0B0B0',
    lineHeight: 18,
  },
  
  inProgressBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(251,191,36,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  
  inProgressText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#FBBF24',
  },
  modalHeaderActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
    gap: 10,
  },
  closeButton: {
    padding: 8,
    minWidth: 40,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: 'transparent',
  },
  emptyStateWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    gap: 12,
  },
});

