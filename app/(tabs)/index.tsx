// Option 1: Using Expo AV (if using Expo)
// Install: npx expo install expo-av expo-file-system

import { emailApi } from '@/api/emailApi';
import {
  extractSavedMeetingIdFromResponse,
  explanationsToPersistentRows,
  meetingApi,
  normalizeFormattedPromptNotesHistory,
  splitPersistedExplanationMainAndTakeaways,
  splitPersistedTakeawayLines,
  takeawayLineTitleAndBody,
  type ContinueMeetingResumeMeta,
  type MeetingNotesImageTranscriptItem,
  type PastMeetingCompactListItem,
} from '@/api/meetingApi';
import {
  getSubscriptionAuthLink,
  subscriptionApi,
  type SubscriptionBillingInterval,
} from '@/api/subscriptionApi';
import type { SummaryPrompt } from '@/api/summaryPromptsApi';
import { WS_BASE_URL } from '@/api/websocketApi';
import { AskAIPanel } from '@/components/AskAIPanel';
import { ContextEditorSheet } from '@/components/ContextEditorSheet';
import { EnhanceNotesPromptSheet } from '@/components/EnhanceNotesPromptSheet';
import { GlobalHelpMenu } from '@/components/GlobalHelpMenu';
import { MeetingNotepad } from '@/components/MeetingNotepad';
import {
  ShimmerActionItemRows,
  ShimmerChipRow,
  ShimmerLines,
} from '@/components/ContentSkeletonShimmer';
import { ModusAINotesSection } from '@/components/ModusAINotesSection';
import { PremiumGateBottomSheet } from '@/components/PremiumGateBottomSheet';
import { ProfileSummaryModal } from '@/components/ProfileSummaryModal';
import { ShareMeetingSheet } from '@/components/ShareMeetingSheet';
import { TranscriptionReadOnlyBlocks } from '@/components/TranscriptionReadOnlyBlocks';
import { showAppAlert } from '@/components/ui/AppAlert';
import { AppText } from '@/components/ui/AppText';
import { AppTextInput } from '@/components/ui/AppTextInput';
import { WaveformBars } from '@/components/WaveForms';
import { useAuthContext } from '@/contexts/AuthContext';
import { useMeeting } from '@/contexts/MeetingContext';
import { usePersonalityContext } from '@/contexts/PersonalityContext';
import { useSelectedContext } from '@/contexts/SelectedContextContext';
import { useSettings } from '@/contexts/SettingsContext';
import { ContextItem, useContextStorage } from '@/hooks/useContextStorage';
import { useDateLocaleTag } from '@/hooks/useDateLocaleTag';
import { useExplain } from '@/hooks/useExplain';
import { useFactCheck } from '@/hooks/useFactCheck';
import { useMeetingSuggestions } from '@/hooks/useMeetingSuggestions';
import { useTranslation } from '@/hooks/useTranslation';
import { audioRecordingService } from '@/services/audioRecordingServicePlatform';
import { registerDraftSessionEndIfMatch } from '@/services/draftSessionBridge';
import { AudioErrorType, fallbackAudioError, parseAudioError } from '@/services/errors/audioErrors';
import {
  afkEntryDedupeKey,
  extractAfkDisplayFields,
  type AfkSession,
  type AfkTranscriptEntry,
  type WhatDidIMiss,
} from '@/utils/afkMeeting';
import { getTranslatedAudioErrorDisplay } from '@/utils/getTranslatedAudioErrorDisplay';
import {
  createPastMeetingSummaryShell,
  mergePastSummarySseEvent,
  pastSummarySseKind,
} from '@/utils/pastMeetingSummaryStream';
import { withLiteralQuotes } from '@/utils/quotedDisplay';
import { isUnsavedDraftEligibleForMainHomePastList } from '@/utils/savedMeetingAge';
import {
  filterNonEmptySavedSuggestionRows,
  getTranscriptionForDisplay,
  getUserNotesForDisplay,
  joinImageTranscriptsForDisplay,
  resolveMeetingNotesImageTranscriptsForPayload,
  splitCombinedMeetingNotes,
} from '@/utils/savedMeetingSuggestions';
import { speakerDisplayLabel } from '@/utils/speakerDisplayLabel';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { Audio } from 'expo-av';
import { activateKeepAwake, deactivateKeepAwake } from 'expo-keep-awake';
import { LinearGradient } from 'expo-linear-gradient';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { AudioLinesIcon, CalendarDaysIcon, CircleAlert, Sparkles } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  AppStateStatus,
  BackHandler,
  Dimensions,
  Image,
  KeyboardAvoidingView,
  Modal,
  PermissionsAndroid,
  Platform,
  Pressable,
  Linking as RNLinking,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Add proper TypeScript interfaces
interface TranscriptItem {
  speaker: number;
  text: string;
  confidence: number;
  timestamp: string;
  /** Elapsed seconds from meeting start (computed at ingestion from server timestamp) */
  elapsedSeconds?: number;
}

// Extended interface for suggestions with ID
interface MeetingSuggestionWithId {
  id: string;
  title: string;
  summary: string;
  priority: string;
  generated_at: string;
  transcription_length: number;
}

interface WebSocketMessage {
  type: string;
  sessionId?: string;
  speaker?: number;
  text?: string;
  confidence?: number;
  timestamp?: string;
  error?: string;
  afkActive?: boolean;
  entry?: { timestamp?: string; speaker?: number; text?: string };
  startedAt?: string;
  endedAt?: string;
  entryCount?: number;
  whatDidIMiss?: WhatDidIMiss;
  afkWindow?: AfkSession & { entryCount?: number };
  afkTranscriptEntries?: AfkTranscriptEntry[];
}

interface QueueCard {
  id: string;
  title: string;
  summary: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  timestamp: string;
}

interface FullTranscriptItem {
  text: string;
  speaker: string;
}

type TabKey = 'transcript' | 'suggestions' | 'factCheck' | 'explain';

const TAB_KEYS: TabKey[] = ['transcript', 'suggestions', 'factCheck', 'explain'];

interface ContextOption {
  value: string;
  label: string;
  description?: string;
  isUserCreated?: boolean;
  createdAt?: Date;
  relativeTime?: string;
  textContent?: string;
}

// Helper function to determine if two texts are related/continuations
const areWordsRelated = (text1: string, text2: string): boolean => {
  const words1 = text1.split(' ').filter(w => w.length > 2); // Ignore very short words
  const words2 = text2.split(' ').filter(w => w.length > 2);
  
  // If either has no meaningful words, not related
  if (words1.length === 0 || words2.length === 0) return false;
  
  // Check if they share significant words
  const commonWords = words1.filter(word => words2.includes(word));
  const overlapRatio = commonWords.length / Math.min(words1.length, words2.length);
  
  return overlapRatio > 0.3; // 30% meaningful word overlap threshold
};

// Helper function to check if text has only one word
const hasOnlyOneWord = (text: string): boolean => {
  const trimmed = text.trim();
  return trimmed.split(/\s+/).length === 1;
};

// Check if new text is a continuation of previous text
const isContinuation = (previousText: string, newText: string): boolean => {
  const prev = previousText.toLowerCase().trim();
  const curr = newText.toLowerCase().trim();
  
  // Same text - definitely a duplicate
  if (prev === curr) return true;
  
  // New text starts with previous text (expansion)
  if (curr.startsWith(prev)) return true;
  
  // Previous text starts with new text (refinement)
  if (prev.startsWith(curr)) return true;
  
  // Check word-level similarity for related content
  return areWordsRelated(prev, curr);
};

// Check if this looks like a completely new sentence/thought
const isNewThought = (previousText: string, newText: string): boolean => {
  const prev = previousText.toLowerCase().trim();
  const curr = newText.toLowerCase().trim();
  
  // Previous sentence ended with punctuation and new text doesn't start similarly
  const prevEndsWithPunctuation = /[.!?]$/.test(previousText.trim());
  const firstWordsDifferent = !curr.startsWith(prev.split(' ')[0]);
  
  return prevEndsWithPunctuation && firstWordsDifferent && !areWordsRelated(prev, curr);
};

// Base context options for meeting types
const baseContextOptions: ContextOption[] = [
  { value: '', label: 'Add Context' },
];

const formatRelativeTime = (date: Date): string => {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSeconds = Math.max(0, Math.floor(diffMs / 1000));

  if (diffSeconds < 60) {
    return 'Just now';
  }

  const minutes = Math.floor(diffSeconds / 60);
  if (minutes < 60) {
    return `${minutes}m ago`;
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours}h ago`;
  }

  const days = Math.floor(hours / 24);
  if (days < 7) {
    return `${days}d ago`;
  }

  const weeks = Math.floor(days / 7);
  if (weeks < 4) {
    return `${weeks}w ago`;
  }

  const months = Math.floor(days / 30);
  if (months < 1) {
    return `${weeks}w ago`;
  }
  if (months < 12) {
    return `${months}mo ago`;
  }

  const years = Math.floor(days / 365);
  return `${years}y ago`;
};

// Helper function to create context options from user contexts
const createContextOptions = (userContexts: ContextItem[]): ContextOption[] => {
  const userContextOptions = userContexts.map(context => {
    const createdAtDate = context.createdAt instanceof Date
      ? context.createdAt
      : new Date(context.createdAt);

    return {
      value: context.id,
      label: context.name,
      description: context.description,
      isUserCreated: true,
      createdAt: createdAtDate,
      relativeTime: formatRelativeTime(createdAtDate),
      textContent: context.textContent,
    };
  });
  
  const allOptions = [...baseContextOptions, ...userContextOptions];
  
  return allOptions;
};

// API function to get queue suggestions
const generateQueueSuggestion = async (transcription: string, usedTitles: string[] = []): Promise<QueueCard | null> => {
  try {
    const response = await fetch('https://modus-backend.onrender.com/generate-queue', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ transcription, usedTitles }),
    });

    if (!response.ok) {
      console.error('Failed to fetch queue suggestion:', response.status);
      return null;
    }

    const json = await response.json();
    const data = json.data;

    console.log(data, 'data returned')
    
    return {
      id: `${Date.now()}`,
      title: data.title,
      summary: data.summary,
      priority: data.priority,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    console.error('Error fetching queue suggestion:', error);
    return null;
  }
};

/** Live meeting: delay before first POST /saved-meetings (Ask AI needs `savedMeetingId` ASAP). */
const LIVE_SAVED_MEETING_CREATE_DELAY_MS = 100;

export default function MeetingAssistantApp() {
  // Auth context
  const { 
    user, 
    logout,
    refreshAuth,
  } = useAuthContext();

  // Onboarding removed - using default values
  const shouldForceMainUI = true;
  const isVisible = false;
  
  // If user is null (logged out), return null immediately
  // This ensures the component doesn't render when logged out
  if (!user) {
    return null;
  }
  

  // Settings context
  const { transcriptFontSize, uiLanguage } = useSettings();
  const insets = useSafeAreaInsets();
  
  // Translation hook
  const { t } = useTranslation();
  const localeTag = useDateLocaleTag();

  // Router for navigation
  const router = useRouter();
  
  // Context storage
  const { contexts: userContexts, addContext, updateContext, refreshContexts } = useContextStorage();
  
  // Selected context from global context (no AsyncStorage delays!)
  const { selectedContextId, setSelectedContextId } = useSelectedContext();
  
  // Meeting state from global context (shared across tabs)
  const { 
    isListening, 
    setIsListening, 
    isPaused, 
    setIsPaused, 
    meetingStartTime, 
    setMeetingStartTime, 
    meetingDuration,
    totalPausedTime,
    pausedAt,
    activeMeeting,
    setActiveMeeting,
    showMeetingView,
    setShowMeetingView,
    isInitialized,
    setIsInitialized,
    isLoadingMeetingFromHistory,
    setIsLoadingMeetingFromHistory,
    initializeAudioService,
    isTransitioning,
    setIsTransitioning,
    audioError,
    setAudioError,
  } = useMeeting();

  // Personality profile
  const { loadProfile } = usePersonalityContext();
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showPersonalityPrompt, setShowPersonalityPrompt] = useState(false);
  const PERSONALITY_PROMPT_SHOWN_KEY = '@personality_prompt_shown';
  
  // Audio service state
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [hasBeenConnectedOnce, setHasBeenConnectedOnce] = useState<boolean>(false);
  const wsReconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wsReconnectAttemptsRef = useRef<number>(0);
  const [transcript, setTranscript] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [errorIcon, setErrorIcon] = useState<React.ReactNode | null>(null);
  const [successMessage, setSuccessMessage] = useState<string>('');
  
  // Tab state
  const [activeTab, setActiveTab] = useState<TabKey>('transcript');
  
  // Sub-tab state for suggestions, fact check and explain
  const [suggestionsSubTab, setSuggestionsSubTab] = useState<'current' | 'history'>('current');
  const [factCheckSubTab, setFactCheckSubTab] = useState<'current' | 'history'>('current');
  const [explainSubTab, setExplainSubTab] = useState<'current' | 'history'>('current');
  const [hasPremiumAccess, setHasPremiumAccess] = useState<boolean>(false); // Default to false until checked
  const [isPremiumChecking, setIsPremiumChecking] = useState<boolean>(false);
  const [showPremiumModal, setShowPremiumModal] = useState<boolean>(false);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoSubmitting, setPromoSubmitting] = useState(false);
  const [isGeneratingSubLink, setIsGeneratingSubLink] = useState<boolean>(false);
  const [isStartingTrial, setIsStartingTrial] = useState(false);
  const [premiumBillingUi, setPremiumBillingUi] = useState<{
    canStartFreeTrial?: boolean;
    canSubscribeCheckout?: boolean;
  }>({});

  // History state for fact checks and explanations
  const [factCheckHistory, setFactCheckHistory] = useState<Array<{id: string, timestamp: string, data: any}>>([]);
  const [explainHistory, setExplainHistory] = useState<Array<{id: string, timestamp: string, data: any}>>([]);
  
  // Save meeting modal state
  const [showSaveMeetingModal, setShowSaveMeetingModal] = useState(false);
  const [meetingNameInput, setMeetingNameInput] = useState('');
  
  // Meeting end modal state
  const [showMeetingEndModal, setShowMeetingEndModal] = useState(false);
  const [meetingEndMode, setMeetingEndMode] = useState<'actions' | 'confirmDiscard'>('actions');
  const [showMeetingPreferredTitleSheet, setShowMeetingPreferredTitleSheet] = useState(false);
  const [meetingPreferredTitleDraft, setMeetingPreferredTitleDraft] = useState('');

  // Meeting notepad (gesture-driven bottom sheet during recording)
  const [meetingNotes, setMeetingNotes] = useState('');
  const [meetingNotesImages, setMeetingNotesImages] = useState<string[]>([]);
  const [meetingNotesImageTranscripts, setMeetingNotesImageTranscripts] = useState<
    MeetingNotesImageTranscriptItem[]
  >([]);
  const [transcriptionNotes, setTranscriptionNotes] = useState('');

  const [showSummaryModal, setShowSummaryModal] = useState(false);
  const [showSummaryShareSheet, setShowSummaryShareSheet] = useState(false);
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [generatedSummary, setGeneratedSummary] = useState<any | null>(null);
  const summaryStreamAbortRef = useRef<AbortController | null>(null);
  const [summaryActiveTab, setSummaryActiveTab] = useState<
    'summary' | 'transcript' | 'afk' | 'suggestions' | 'factChecks' | 'explain'
  >('summary');
  const [summaryKeyPointsExpanded, setSummaryKeyPointsExpanded] = useState(false);

  /** AFK (away) — WebSocket protocol + persistence per desktop handoff */
  const [isAfkMode, setIsAfkMode] = useState(false);
  const [isAfkActionPending, setIsAfkActionPending] = useState(false);
  const [isAfkSummaryGenerating, setIsAfkSummaryGenerating] = useState(false);
  const [afkSessions, setAfkSessions] = useState<AfkSession[]>([]);
  const [afkTranscriptEntries, setAfkTranscriptEntries] = useState<AfkTranscriptEntry[]>([]);
  const [latestAfkSummary, setLatestAfkSummary] = useState<WhatDidIMiss | null>(null);
  const [showAfkCatchupModal, setShowAfkCatchupModal] = useState(false);
  const [afkCatchupModalData, setAfkCatchupModalData] = useState<{
    whatDidIMiss: WhatDidIMiss | null;
    entries: AfkTranscriptEntry[];
    window?: AfkSession & { entryCount?: number };
  } | null>(null);

const [meetings, setMeetings] = useState<any[]>([]);
  const [showEnhanceNotesSheet, setShowEnhanceNotesSheet] = useState(false);
  const [isRegeneratingFormattedNotes, setIsRegeneratingFormattedNotes] = useState(false);
const [loadingMeetings, setLoadingMeetings] = useState(false);
const [meetingsLoadError, setMeetingsLoadError] = useState(false);

  /** Same merge/sort as History "All"; home only shows this many rows. */
  const RECENT_SESSIONS_LIMIT = 10;
  /** Match history first past-meetings fetch so sort + slice matches "See all". */
  const RECENT_SESSIONS_FETCH_PAST = 30;

  const summaryScrollContentStyle = useMemo(
    () => ({
      paddingBottom: Math.max(insets.bottom, 24) + 48 + 90,
    }),
    [insets.bottom]
  );

  const tabScrollContentStyle = useMemo(
    () => [
      styles.tabScrollContent,
      {
        paddingLeft: 8,
        paddingRight: Math.max(32, insets.right + 28),
      },
    ],
    [insets.right]
  );

  // Show error as alert (no inline error display)
  useEffect(() => {
    if (!error) return;
    const icon = errorIcon ?? <CircleAlert size={44} color="#FFFFFF" />;
    showAppAlert(
      t('common.error'),
      error,
      [{ text: t('common.continue'), onPress: () => { setError(''); setErrorIcon(null); } }],
      { icon }
    );
  }, [error, errorIcon, t]);

  // Context selection screen
  const [showContextScreen, setShowContextScreen] = useState(false);
  const [isCreatingContext, setIsCreatingContext] = useState(false);
  const [isSubmittingContext, setIsSubmittingContext] = useState(false);
  const [newContextName, setNewContextName] = useState('');
  const [newContextDescription, setNewContextDescription] = useState('');
  const [newContextText, setNewContextText] = useState('');
  
  // Loaded meeting suggestions (separate from live suggestions)
  const [loadedSuggestions, setLoadedSuggestions] = useState<MeetingSuggestionWithId[]>([]);
  
  // Saved suggestions from current session
  const [savedSuggestions, setSavedSuggestions] = useState<MeetingSuggestionWithId[]>([]);
  
  // Track if first suggestion has been generated
  const [hasGeneratedFirstSuggestion, setHasGeneratedFirstSuggestion] = useState(false);
  
  // Transcript state - store all final transcripts
  const [finalTranscripts, setFinalTranscripts] = useState<TranscriptItem[]>([]);
  const [currentTranscriptIndex, setCurrentTranscriptIndex] = useState<number>(-1);
  
  // Legacy state (keeping for compatibility)
  const [transcripts, setTranscripts] = useState<TranscriptItem[]>([]);
  const [fullTranscript, setFullTranscript] = useState<FullTranscriptItem[]>([]);
  const [forcedShowMain, setForcedShowMain] = useState(true);
  /** Start Session pressed: keep hero on "Ready" + disabled button until transition (no listening hero flash). */
  const [isStartingSessionFromHome, setIsStartingSessionFromHome] = useState(false);
  const [currentScrollPage, setCurrentScrollPage] = useState(0);

  const transcriptTypography = useMemo(() => {
    switch (transcriptFontSize) {
      case 'small':
        return {
          spotifyTranscriptText: { fontSize: 17, lineHeight: 24 } as const,
          currentTranscriptText: { fontSize: 18 } as const,
          transcriptText: { fontSize: 14, lineHeight: 22 } as const,
          suggestionTitle: { fontSize: 13, lineHeight: 18 } as const,
          suggestionSummary: { fontSize: 12, lineHeight: 17 } as const,
          factCheckAssessment: { fontSize: 13, lineHeight: 18 } as const,
          statementText: { fontSize: 13, lineHeight: 17 } as const,
          explanationText: { fontSize: 12, lineHeight: 17 } as const,
          explanationConcept: { fontSize: 13, lineHeight: 18 } as const,
        };
      case 'large':
        return {
          spotifyTranscriptText: { fontSize: 21, lineHeight: 30 } as const,
          currentTranscriptText: { fontSize: 22 } as const,
          transcriptText: { fontSize: 18, lineHeight: 27 } as const,
          suggestionTitle: { fontSize: 17, lineHeight: 24 } as const,
          suggestionSummary: { fontSize: 16, lineHeight: 22 } as const,
          factCheckAssessment: { fontSize: 17, lineHeight: 24 } as const,
          statementText: { fontSize: 17, lineHeight: 23 } as const,
          explanationText: { fontSize: 16, lineHeight: 22 } as const,
          explanationConcept: { fontSize: 17, lineHeight: 24 } as const,
        };
      case 'medium':
      default:
        return {
          spotifyTranscriptText: { fontSize: 19, lineHeight: 27 } as const,
          currentTranscriptText: { fontSize: 20 } as const,
          transcriptText: { fontSize: 16, lineHeight: 24 } as const,
          suggestionTitle: { fontSize: 15, lineHeight: 21 } as const,
          suggestionSummary: { fontSize: 14, lineHeight: 19 } as const,
          factCheckAssessment: { fontSize: 15, lineHeight: 21 } as const,
          statementText: { fontSize: 15, lineHeight: 20 } as const,
          explanationText: { fontSize: 14, lineHeight: 19 } as const,
          explanationConcept: { fontSize: 15, lineHeight: 21 } as const,
        };
    }
  }, [transcriptFontSize]);


  const [editingContextId, setEditingContextId] = useState<string | null>(null);
  const contextOptions = useMemo(() => createContextOptions(userContexts), [userContexts]);
  const userContextOptions = useMemo(
    () => contextOptions.filter(option => option.value),
    [contextOptions]
  );
  const currentContextOption = useMemo(
    () => contextOptions.find(option => option.value === selectedContextId),
    [contextOptions, selectedContextId]
  );
  const editingContext = useMemo(
    () => (editingContextId ? userContexts.find(context => context.id === editingContextId) || null : null),
    [editingContextId, userContexts]
  );

  const resetNewContextForm = useCallback(() => {
    setNewContextName('');
    setNewContextDescription('');
    setNewContextText('');
  }, []);

  const handleCancelCreateContext = useCallback(() => {
    resetNewContextForm();
    setIsCreatingContext(false);
  }, [resetNewContextForm]);

  const handleStartEditContext = useCallback((contextId: string) => {
    const contextToEdit = userContexts.find(context => context.id === contextId);
    if (!contextToEdit) {
      return;
    }

    setEditingContextId(contextId);
    setIsCreatingContext(false);
    setNewContextName(contextToEdit.name || '');
    setNewContextDescription(contextToEdit.description || '');
    setNewContextText(contextToEdit.textContent || '');
  }, [userContexts]);

  const handleCancelEditContext = useCallback(() => {
    resetNewContextForm();
    setEditingContextId(null);
    setIsCreatingContext(false);
  }, [resetNewContextForm]);

  const handleCreateContext = useCallback(async () => {
    if (!newContextName.trim()) {
      showAppAlert(t('common.error'), t('context.pleaseEnterContextName'));
      return;
    }

    if (!newContextText.trim()) {
      showAppAlert(t('common.error'), t('context.pleaseEnterContextContent'));
      return;
    }

    setIsSubmittingContext(true);

    try {
      const newContext: ContextItem = {
        id: Date.now().toString(),
        name: newContextName,
        description: newContextDescription,
        files: [],
        textContent: newContextText,
        createdAt: new Date(),
      };

      const createdContext = await addContext(newContext);
      if (createdContext) {
        setSelectedContextId(createdContext.id);
      }

      resetNewContextForm();
      setIsCreatingContext(false);
      setEditingContextId(null);
      showAppAlert(t('common.success'), t('context.contextCreatedSuccessfully'));
    } catch (error) {
      console.error('Error creating context:', error);
      showAppAlert(t('common.error'), t('context.failedToCreateContext'));
    } finally {
      setIsSubmittingContext(false);
    }
  }, [
    addContext,
    newContextDescription,
    newContextName,
    newContextText,
    resetNewContextForm,
    t,
  ]);

  const handleSaveEditedContext = useCallback(async () => {
    if (!editingContext || !editingContextId) {
      return;
    }

    if (!newContextName.trim()) {
      showAppAlert(t('common.error'), t('context.pleaseEnterContextName'));
      return;
    }

    if (!newContextText.trim()) {
      showAppAlert(t('common.error'), t('context.pleaseEnterContextContent'));
      return;
    }

    try {
      const updatedContext: ContextItem = {
        ...editingContext,
        name: newContextName.trim(),
        description: newContextDescription.trim(),
        textContent: newContextText.trim(),
      };

      const savedContext = await updateContext(updatedContext);
      if (savedContext) {
        setSelectedContextId(savedContext.id);
      }

      resetNewContextForm();
      setEditingContextId(null);
      setIsCreatingContext(false);
      showAppAlert(t('common.success'), t('context.contextUpdatedSuccessfully'));
    } catch (error) {
      console.error('Error updating context:', error);
      showAppAlert(t('common.error'), t('context.failedToUpdateContext'));
    }
  }, [
    editingContext,
    editingContextId,
    newContextDescription,
    newContextName,
    newContextText,
    resetNewContextForm,
    updateContext,
    t,
  ]);
  
  useEffect(() => {
    if (editingContextId && !userContexts.find(context => context.id === editingContextId)) {
      handleCancelEditContext();
    }
  }, [editingContextId, handleCancelEditContext, userContexts]);
  const [isContextDropdownExpanded, setIsContextDropdownExpanded] = useState(false);
  const [queueCards, setQueueCards] = useState<QueueCard[]>([]);
  const [speakersSpoken, setSpeakersSpoken] = useState<Set<number>>(new Set());
  const [isRequestingCard, setIsRequestingCard] = useState<boolean>(false);

  // Recent Sessions: same data rules as History tab "All" (past + saved, date desc, dedupe), capped at RECENT_SESSIONS_LIMIT.
  const loadRecentMeetings = useCallback(async () => {
    try {
      setLoadingMeetings(true);
      setMeetingsLoadError(false);

      const [pastOutcome, savedOutcome] = await Promise.allSettled([
        meetingApi.getPastMeetings(1, RECENT_SESSIONS_FETCH_PAST),
        meetingApi.getSavedMeetings(),
      ]);

      const pastRows =
        pastOutcome.status === 'fulfilled' ? pastOutcome.value.meetings || [] : [];
      if (pastOutcome.status === 'rejected') {
        console.error('❌ Error loading past meetings for recent sessions:', pastOutcome.reason);
      }

      let savedRows: any[] = [];
      if (savedOutcome.status === 'fulfilled') {
        const raw = savedOutcome.value.meetings || [];
        savedRows = raw.filter((m: { createdAt?: string }) =>
          isUnsavedDraftEligibleForMainHomePastList(m?.createdAt)
        );
      } else {
        console.error('❌ Error loading saved meetings for recent sessions:', savedOutcome.reason);
      }

      /** First utterance text only — mirrors history `parseTranscription` / card preview (no bracket time, no "Speaker N:"). */
      const firstUtteranceFromRawTranscription = (raw: string | undefined): string => {
        const t = (raw || '').trim();
        if (!t) return '';
        const line = t.split(/\r?\n/).find((l) => l.trim().length > 0);
        if (!line) return '';
        const trimmed = line.trim();
        const bracketMatch = trimmed.match(/^\[(.*?)\]\s*(.*?):\s*(.*)$/);
        if (bracketMatch?.[3] != null) {
          return bracketMatch[3].trim();
        }
        const speakerOnly = trimmed.match(/^\s*Speaker\s*\d+\s*:\s*(.*)$/i);
        if (speakerOnly?.[1]) {
          return speakerOnly[1].trim();
        }
        return trimmed;
      };

      const mapPast = (meeting: PastMeetingCompactListItem) => {
        return {
          id: meeting.id,
          name: meeting.title || 'Meeting',
          date: meeting.createdAt,
          language: 'English',
          duration: undefined,
          description: meeting.summaryOverviewPreview || '',
          previewText: meeting.summaryOverviewPreview || '',
          isSavedMeeting: false,
        };
      };

      const mapSaved = (saved: any) => ({
        id: saved.id,
        name: saved.preferredMeetingTitle || saved.title || 'Unsaved Meeting',
        date: saved.createdAt || new Date().toISOString(),
        language: saved.language || 'English',
        duration: saved.duration_seconds,
        description: '',
        previewText: firstUtteranceFromRawTranscription(saved.transcription),
        isSavedMeeting: true,
      });

      const pastMapped = pastRows.map(mapPast);
      const savedMapped = savedRows.map(mapSaved);
      const byId = new Map<string, (typeof pastMapped)[number]>();
      for (const m of pastMapped) byId.set(m.id, m);
      // Overwrite with saved rows so draft meetings stay visible when id also appears in past list.
      for (const m of savedMapped) {
        byId.set(m.id, m);
      }
      const merged = Array.from(byId.values()).sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      );

      setMeetings(merged.slice(0, RECENT_SESSIONS_LIMIT));
      setMeetingsLoadError(pastOutcome.status === 'rejected' && savedOutcome.status === 'rejected');
    } catch (error) {
      console.error('❌ Error loading recent meetings:', error);
      setMeetings([]);
      setMeetingsLoadError(true);
    } finally {
      setLoadingMeetings(false);
    }
  }, []);

  // Helper to format duration
  const formatMeetingDuration = (durationSeconds?: number) => {
    if (!durationSeconds || durationSeconds <= 0) return '0.00';
    
    const minutes = Math.floor(durationSeconds / 60);
    const seconds = durationSeconds % 60;
    
    return `${minutes}.${seconds.toString().padStart(2, '0')}`;
  };

  const formatSecondsToTimestamp = (seconds: number) => {
    if (typeof seconds !== 'number' || isNaN(seconds) || seconds < 0 || seconds > 86400) {
      return '0.00';
    }
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}.${secs.toString().padStart(2, '0')}`;
  };

  /** Convert server timestamp (ISO, seconds since start, or ms since start) to elapsed seconds from meeting start */
  const parseTimestampToElapsedSeconds = useCallback((
    raw: string | number,
    startTime: number | null,
    totalPausedMs: number,
    nowPausedAt: number | null
  ): number | null => {
    if (raw == null || raw === '') return null;
    const str = typeof raw === 'number' ? String(raw) : raw;
    const isIso = str.includes('T') || /^\d{4}-\d{2}-\d{2}/.test(str);
    if (isIso) {
      const t = new Date(str).getTime();
      if (Number.isNaN(t) || startTime == null) return null;
      let elapsedMs = t - startTime - totalPausedMs;
      if (nowPausedAt != null) elapsedMs -= Date.now() - nowPausedAt;
      const sec = Math.floor(elapsedMs / 1000);
      return sec >= 0 && sec < 86400 ? sec : null;
    }
    const num = parseFloat(str);
    if (Number.isNaN(num)) return null;
    if (num < 86400) {
      let sec = num - totalPausedMs / 1000;
      if (nowPausedAt != null) sec -= (Date.now() - nowPausedAt) / 1000;
      return sec >= 0 && sec < 86400 ? Math.floor(sec) : null;
    }
    if (num >= 86400 && num < 86400000 * 24) {
      let ms = num - totalPausedMs;
      if (nowPausedAt != null) ms -= Date.now() - nowPausedAt;
      const sec = Math.floor(ms / 1000);
      return ms >= 0 && sec < 86400 ? sec : null;
    }
    if (num >= 1e12 && startTime != null) {
      let elapsedMs = num - startTime - totalPausedMs;
      if (nowPausedAt != null) elapsedMs -= Date.now() - nowPausedAt;
      const sec = Math.floor(elapsedMs / 1000);
      return sec >= 0 && sec < 86400 ? sec : null;
    }
    return null;
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadRecentMeetings();
    }, [loadRecentMeetings])
  );

  
  // Get the current transcription text for meeting features
  const currentTranscriptionText = useMemo(
    () =>
      finalTranscripts
        .map((item) =>
          `${speakerDisplayLabel(t, item.speaker, (item as { speakerLabel?: string }).speakerLabel)}: ${item.text}`
        )
        .join(' '),
    [finalTranscripts, t]
  );
  
  
  // Meeting features hooks
  const { 
    currentSuggestion, 
    suggestions, 
    isLoading: isGeneratingSuggestion, 
    error: suggestionError,
    generateSuggestion,
    getNextSuggestion,
    removeSuggestion,
    clearCurrentSuggestion,
    clearPreloadedQueue,
    usedTitles,
    setUsedTitles
  } = useMeetingSuggestions({
    transcription: currentTranscriptionText,
    contextId: selectedContextId || undefined,
    isListening: isListening,
    getCurrentSessionId: () => currentSessionIdRef.current,
    onNetworkError: () => console.warn('⚠️ Network error detected in suggestions - will retry silently'),
  });
  
  const { 
    factCheckData, 
    isLoading: isFactChecking, 
    error: factCheckError,
    performFactCheck,
    clearFactCheck 
  } = useFactCheck({
    transcription: currentTranscriptionText,
    transcripts: finalTranscripts,
    contextId: selectedContextId || undefined,
    lookback: 4,
  });
  
  const { 
    explainData, 
    isLoading: isExplaining, 
    error: explainError,
    performExplain,
    clearExplain 
  } = useExplain({
    transcription: currentTranscriptionText,
    transcripts: finalTranscripts,
    contextId: selectedContextId || undefined,
    lookback: 5,
  });
  
  const buildSummaryPayload = useCallback(() => {
    const transcriptsPayload = finalTranscripts.map((item) => ({
      timestamp: item.timestamp || new Date().toISOString(),
      speaker: item.speaker,
      text: item.text,
    }));

    const queueCardsPayload = queueCards.map((card) => ({
      title: card.title,
      summary: card.summary,
      priority: card.priority,
    }));

    const savedCardsPayload = savedSuggestions.map((suggestion) => ({
      title: suggestion.title,
      summary: suggestion.summary,
      priority: suggestion.priority,
    }));

    const currentFactCheckPayload = factCheckData
      ? {
          statements: factCheckData.statements?.map((statement: any) => ({
            statement: statement.statement,
            verdict: statement.verdict || (statement.is_accurate ? 'true' : 'false'),
            explanation: statement.explanation,
            confidence: statement.confidence,
          })),
        }
      : undefined;

    const pastFactChecksPayload = factCheckHistory.flatMap((historyItem) => {
      if (historyItem.data?.statements) {
        return historyItem.data.statements.map((statement: any) => ({
          statement: statement.statement,
          verdict: statement.verdict || (statement.is_accurate ? 'true' : 'false'),
          explanation: statement.explanation,
          confidence: statement.confidence,
        }));
      }
      return [];
    });

    const currentExplainPayload = explainData?.explanations?.length
      ? { explanations: explanationsToPersistentRows(explainData.explanations as any) }
      : undefined;

    const pastExplainsPayload = explainHistory.flatMap((historyItem) =>
      historyItem.data?.explanations?.length
        ? explanationsToPersistentRows(historyItem.data.explanations as any)
        : []
    );

    const payload: any = {
      transcripts: transcriptsPayload,
      queueCards: queueCardsPayload,
      savedCards: savedCardsPayload,
      currentFactCheck: currentFactCheckPayload,
      pastFactChecks: pastFactChecksPayload,
      currentExplain: currentExplainPayload,
      pastExplains: pastExplainsPayload,
      speakerLabels: {},
      speakersSpoken: Array.from(speakersSpoken),
    };

    // Add preferredTitle if a context is selected
    if (currentContextOption?.label && currentContextOption.value) {
      payload.preferredTitle = currentContextOption.label;
      payload.contextId = currentContextOption.value; 
    }

    payload.afkSessions = afkSessions;
    payload.afkTranscriptEntries = afkTranscriptEntries;
    if (latestAfkSummary) {
      payload.whatDidIMiss = latestAfkSummary;
    }

    return payload;
  }, [
    finalTranscripts,
    queueCards,
    savedSuggestions,
    factCheckData,
    factCheckHistory,
    explainData,
    explainHistory,
    currentContextOption,
    speakersSpoken,
    afkSessions,
    afkTranscriptEntries,
    latestAfkSummary,
  ]);

  /** Desktop-style continue/resume: correct PUT targets and skip duplicate POST. */
  const continueResumeSavedIdRef = useRef<string | null>(null);
  const continueResumeSummaryIdRef = useRef<string | null>(null);
  const continueResumeSummaryOnlyRef = useRef(false);
  const continueResumePinnedTitleRef = useRef<string | null>(null);

  const clearContinueResumeContext = useCallback(() => {
    continueResumeSavedIdRef.current = null;
    continueResumeSummaryIdRef.current = null;
    continueResumeSummaryOnlyRef.current = false;
    continueResumePinnedTitleRef.current = null;
  }, []);

  const applyContinueResumeContextFromMeetingData = useCallback(
    (meetingData: {
      id?: string;
      resumeMeta?: ContinueMeetingResumeMeta | null;
      preferredMeetingTitleForResume?: string | null;
    }) => {
      const rm = meetingData?.resumeMeta;
      const midRaw = meetingData?.id;
      if (!rm || midRaw == null || String(midRaw).trim() === '') {
        clearContinueResumeContext();
        return;
      }
      const mid = String(midRaw);
      const pin = meetingData.preferredMeetingTitleForResume;
      continueResumePinnedTitleRef.current =
        typeof pin === 'string' && pin.trim() !== '' ? pin.trim() : null;

      if (rm.resumeSource === 'past') {
        continueResumeSummaryIdRef.current = mid;
        if (rm.linkedSavedMeetingId) {
          continueResumeSavedIdRef.current = String(rm.linkedSavedMeetingId);
          continueResumeSummaryOnlyRef.current = false;
        } else {
          continueResumeSavedIdRef.current = null;
          continueResumeSummaryOnlyRef.current = true;
        }
      } else {
        continueResumeSavedIdRef.current = mid;
        continueResumeSummaryOnlyRef.current = false;
        continueResumeSummaryIdRef.current = rm.promotedToSummaryId
          ? String(rm.promotedToSummaryId)
          : null;
      }
    },
    [clearContinueResumeContext]
  );

  const isContinueResumeActive = () =>
    continueResumeSummaryOnlyRef.current ||
    !!continueResumeSummaryIdRef.current ||
    !!continueResumeSavedIdRef.current;

  /** Desktop `continueFromExistingMeetingSummary`: only skip pre-store DELETE when re-opening a past summary without a linked saved draft. */
  const isContinueFromExistingMeetingSummary = () => continueResumeSummaryOnlyRef.current;

  // Build payload for saved meeting (auto-save)
  const buildSavedMeetingPayload = useCallback(() => {
    const transcriptsPayload = finalTranscripts.map((item) => ({
      timestamp: item.timestamp || new Date().toISOString(),
      speaker: item.speaker,
      text: item.text,
    }));

    const suggestionsPayload = filterNonEmptySavedSuggestionRows(savedSuggestions).map((suggestion) => ({
      title: suggestion.title,
      summary: suggestion.summary,
      priority: suggestion.priority,
    }));

    // Combine current and past fact checks
    const allFactChecks: Array<{ statement: string; verdict: string; explanation: string; confidence: string }> = [];
    
    // Add current fact check if exists
    if (factCheckData?.statements) {
      factCheckData.statements.forEach((statement: any) => {
        allFactChecks.push({
          statement: statement.statement,
          verdict: statement.verdict || (statement.is_accurate ? 'true' : 'false'),
          explanation: statement.explanation,
          confidence: statement.confidence || 'medium',
        });
      });
    }
    
    // Add past fact checks
    factCheckHistory.forEach((historyItem) => {
      if (historyItem.data?.statements) {
        historyItem.data.statements.forEach((statement: any) => {
          allFactChecks.push({
            statement: statement.statement,
            verdict: statement.verdict || (statement.is_accurate ? 'true' : 'false'),
            explanation: statement.explanation,
            confidence: statement.confidence || 'medium',
          });
        });
      }
    });

    const allExplanations: Array<{ topic: string; explanation: string; context_relevance: string }> = [];
    if (explainData?.explanations?.length) {
      allExplanations.push(...explanationsToPersistentRows(explainData.explanations as any));
    }
    explainHistory.forEach((historyItem) => {
      if (historyItem.data?.explanations?.length) {
        allExplanations.push(...explanationsToPersistentRows(historyItem.data.explanations as any));
      }
    });

    const payload: any = {
      transcripts: transcriptsPayload,
      suggestions: suggestionsPayload,
      factChecks: allFactChecks,
      explanations: allExplanations,
    };

    const pinnedTitle = continueResumePinnedTitleRef.current;
    if (typeof pinnedTitle === 'string' && pinnedTitle.trim() !== '') {
      payload.preferredMeetingTitle = pinnedTitle.trim();
    } else if (currentContextOption?.label && currentContextOption.value) {
      payload.preferredMeetingTitle = currentContextOption.label;
    }

    // User notes only; OCR lives in meetingNotesImageTranscripts (aligned with backend)
    payload.meetingNotes = meetingNotes;
    payload.meetingNotesImages = meetingNotesImages;
    payload.meetingNotesImageTranscripts = resolveMeetingNotesImageTranscriptsForPayload(
      meetingNotesImageTranscripts,
      transcriptionNotes
    );

    payload.afkSessions = afkSessions;
    payload.afkTranscriptEntries = afkTranscriptEntries;
    if (latestAfkSummary) {
      payload.whatDidIMiss = latestAfkSummary;
    }

    return payload;
  }, [
    finalTranscripts,
    savedSuggestions,
    factCheckData,
    factCheckHistory,
    explainData,
    explainHistory,
    currentContextOption,
    meetingNotes,
    transcriptionNotes,
    meetingNotesImages,
    meetingNotesImageTranscripts,
    afkSessions,
    afkTranscriptEntries,
    latestAfkSummary,
  ]);

  const buildSavedMeetingPayloadRef = useRef(buildSavedMeetingPayload);
  useEffect(() => {
    buildSavedMeetingPayloadRef.current = buildSavedMeetingPayload;
  }, [buildSavedMeetingPayload]);

  const summaryData = generatedSummary?.summary ?? null;
  const summaryTranscription = generatedSummary?.transcription ?? '';

  const summaryModusFormattedAI = useMemo(
    () => generatedSummary?.summary?.formattedAINotes ?? generatedSummary?.formattedAINotes ?? '',
    [generatedSummary?.summary?.formattedAINotes, generatedSummary?.formattedAINotes]
  );
  const summaryModusPromptHistory = useMemo(
    () =>
      normalizeFormattedPromptNotesHistory(
        generatedSummary?.formattedPromptNotesHistory ??
          generatedSummary?.summary?.formattedPromptNotesHistory
      ),
    [
      generatedSummary?.formattedPromptNotesHistory,
      generatedSummary?.summary?.formattedPromptNotesHistory,
    ]
  );
  const summaryUserNotesForDisplay = useMemo(() => {
    const g = generatedSummary;
    if (!g) return '';
    if ('meetingNotesUser' in g && g.meetingNotesUser != null) return String(g.meetingNotesUser);
    const txs = g.meetingNotesImageTranscripts;
    if (Array.isArray(txs) && txs.length > 0) {
      return String(g.meetingNotes ?? '').trim();
    }
    const hasImages = !!(g.meetingNotesImages?.length);
    return splitCombinedMeetingNotes(String(g.meetingNotes ?? ''), hasImages).user;
  }, [generatedSummary]);

  const summaryTranscriptionNotesForDisplay = useMemo(() => {
    const g = generatedSummary;
    if (!g) return '';
    if ('meetingNotesTranscription' in g && g.meetingNotesTranscription != null) {
      return String(g.meetingNotesTranscription);
    }
    const txs = g.meetingNotesImageTranscripts;
    if (Array.isArray(txs) && txs.length > 0) {
      return joinImageTranscriptsForDisplay(txs);
    }
    const hasImages = !!(g.meetingNotesImages?.length);
    return splitCombinedMeetingNotes(String(g.meetingNotes ?? ''), hasImages).transcription;
  }, [generatedSummary]);

  /** Same idea as meeting-details recap: typed notes, image OCR block, or combined meetingNotes all count.
   *  Also allow Enhance when Modus notes exist without user notes (transcript-only generation). */
  const summaryHasNotesForEnhance = useMemo(
    () =>
      !!(generatedSummary?.meetingNotes ?? '').trim() ||
      !!summaryUserNotesForDisplay.trim() ||
      !!summaryTranscriptionNotesForDisplay.trim() ||
      !!String(summaryModusFormattedAI).trim() ||
      summaryModusPromptHistory.length > 0,
    [
      generatedSummary?.meetingNotes,
      summaryUserNotesForDisplay,
      summaryTranscriptionNotesForDisplay,
      summaryModusFormattedAI,
      summaryModusPromptHistory,
    ]
  );

  const parseTranscriptLine = useCallback(
    (line: string) => {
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
    },
    []
  );
  const summaryInsights = generatedSummary?.insights ?? null;

  const summarySentimentPill = useMemo(() => {
    const raw = summaryData?.sentiment?.toLowerCase?.() ?? '';
    if (!raw) return null;
    if (/\b(positive|optimistic|good|great|happy)\b/.test(raw))
      return { label: t('meeting.sentimentPositive'), mood: 'positive' as const };
    if (/\b(negative|pessimistic|bad|concern|frustrat)\b/.test(raw))
      return { label: t('meeting.sentimentNegative'), mood: 'negative' as const };
    if (/\b(neutral|mixed|moderate)\b/.test(raw))
      return { label: t('meeting.sentimentNeutral'), mood: 'neutral' as const };
    return { label: raw.slice(0, 20) + (raw.length > 20 ? '…' : ''), mood: 'neutral' as const };
  }, [summaryData?.sentiment, t]);

  const summarySuggestions = useMemo(() => {
    if (generatedSummary?.suggestions) {
      return generatedSummary.suggestions;
    }
    if (queueCards.length > 0) {
      return queueCards.map((card) => ({
        title: card.title,
        summary: card.summary,
        priority: card.priority,
      }));
    }
    return [];
  }, [generatedSummary, queueCards]);

  const summaryFactChecks = useMemo(() => {
    if (generatedSummary?.factChecks) {
      return generatedSummary.factChecks;
    }
    if (factCheckData?.statements) {
      return factCheckData.statements.map((statement: any) => ({
        statement: statement.statement,
        verdict: statement.verdict,
        explanation: statement.explanation,
        confidence: statement.confidence,
      }));
    }
    return [];
  }, [generatedSummary, factCheckData]);

  const summaryExplanations = useMemo(() => {
    let rows: any[] = [];
    if (generatedSummary?.explanations?.length) {
      rows = explanationsToPersistentRows(
        generatedSummary.explanations.map((r: any) => ({
          concept: r.topic,
          explanation: r.explanation,
          relevance: r.context_relevance,
          ...(Array.isArray(r.key_takeaways) && r.key_takeaways.length > 0
            ? { key_takeaways: r.key_takeaways }
            : {}),
        }))
      ).map((r) => ({
        topic: r.topic,
        explanation: r.explanation,
        context_relevance: r.context_relevance,
      }));
    } else if (explainData?.explanations?.length) {
      rows = explanationsToPersistentRows(explainData.explanations as any).map((r) => ({
        topic: r.topic,
        explanation: r.explanation,
        context_relevance: r.context_relevance,
      }));
    }
    return rows;
  }, [generatedSummary, explainData]);

  const summaryAfkDisplay = useMemo(() => {
    const fromApi = extractAfkDisplayFields(generatedSummary);
    const what = fromApi.whatDidIMiss ?? latestAfkSummary;
    const sessions = fromApi.afkSessions.length ? fromApi.afkSessions : afkSessions;
    const entries = fromApi.afkTranscriptEntries.length
      ? fromApi.afkTranscriptEntries
      : afkTranscriptEntries;
    return { what, sessions, entries };
  }, [generatedSummary, latestAfkSummary, afkSessions, afkTranscriptEntries]);

  const showSummaryAfkTab = useMemo(() => {
    const d = summaryAfkDisplay;
    return (
      (d.entries?.length ?? 0) > 0 ||
      !!d.what?.overview ||
      !!(d.what?.key_points && d.what.key_points.length > 0) ||
      (d.sessions?.length ?? 0) > 0
    );
  }, [summaryAfkDisplay]);

  useEffect(() => {
    if (summaryActiveTab === 'afk' && !showSummaryAfkTab) {
      setSummaryActiveTab('transcript');
    }
  }, [summaryActiveTab, showSummaryAfkTab]);

  // Properly typed refs
  const wsRef = useRef<WebSocket | null>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const recordingIntervalRef = useRef<number | null>(null);
  const lastFinalTranscript = useRef<string>(''); // Track last final transcript to avoid duplicates
  const scrollViewRef = useRef<ScrollView>(null);
  const transcriptScrollViewRef = useRef<ScrollView>(null);
  const tabScrollViewRef = useRef<ScrollView>(null);
  const tabNavigationScrollViewRef = useRef<ScrollView>(null);
  const isProgrammaticScrollRef = useRef<boolean>(false);

  const queueCardsRef = useRef<QueueCard[]>([]);
  const pendingRequestsRef = useRef<number>(0);
  const hasClearedInitialSessionRef = useRef<boolean>(false);
  const isListeningRef = useRef<boolean>(false);
  const isPausedRef = useRef<boolean>(false);
  const autoSaveTimerRef = useRef<number | null>(null);
  const previousPremiumAccessRef = useRef<boolean>(false);
  const [savedMeetingId, setSavedMeetingId] = useState<string | null>(null);

  const effectiveSummaryMeetingId = useMemo(() => {
    const g = generatedSummary;
    const fromSummary = g?.id ?? g?._id ?? g?.meetingId;
    if (fromSummary != null && String(fromSummary).trim() !== '') {
      return String(fromSummary);
    }
    return savedMeetingId ?? null;
  }, [generatedSummary, savedMeetingId]);

  /** Past-meeting id for Share / Enhance only — saved-meeting ids are rejected by those APIs. */
  const pastMeetingIdForSummaryFeatures = useMemo(() => {
    const g = generatedSummary;
    if (!g?.summary) return null;
    const raw = g.id ?? g._id ?? g.meetingId;
    if (raw == null || String(raw).trim() === '') return null;
    return String(raw);
  }, [generatedSummary]);

  const handleSummaryShareSubmit = useCallback(
    async (email: string, recipientName?: string) => {
      const mid = pastMeetingIdForSummaryFeatures;
      if (!mid) {
        throw new Error(t('premium.continueAndSave'));
      }
      const response = await meetingApi.shareMeeting(mid, email, recipientName, uiLanguage);
      return response.message || 'Meeting summary shared successfully';
    },
    [pastMeetingIdForSummaryFeatures, t, uiLanguage]
  );

  const showSummaryModusNotes =
    isGeneratingSummary ||
    !!String(summaryModusFormattedAI).trim() ||
    summaryModusPromptHistory.length > 0 ||
    (!!effectiveSummaryMeetingId && summaryHasNotesForEnhance);

  const summaryOverviewHasContent = !!summaryData?.overview?.trim();
  const summaryActionItemsHasContent = !!(summaryData?.action_items?.length);
  const summaryKeyPointsHasContent = !!(summaryData?.key_points?.length);
  const summaryParticipantsHasContent = !!(summaryData?.participants?.length);

  const showModusMarkdownSkeleton =
    isGeneratingSummary &&
    !String(summaryModusFormattedAI ?? '').trim() &&
    summaryModusPromptHistory.length === 0;

  const showOverviewSkeleton = isGeneratingSummary && !summaryOverviewHasContent;
  const showActionItemsSkeleton = isGeneratingSummary && !summaryActionItemsHasContent;
  const showKeyPointsSkeleton = isGeneratingSummary && !summaryKeyPointsHasContent;
  const showParticipantsSkeleton = isGeneratingSummary && !summaryParticipantsHasContent;

  useEffect(() => {
    if (isGeneratingSummary && summaryData && !summaryData.key_points?.length) {
      setSummaryKeyPointsExpanded(true);
    }
  }, [isGeneratingSummary, summaryData?.key_points?.length]);

  const createSavedMeetingTimerRef = useRef<number | null>(null);
  const updateSavedMeetingTimerRef = useRef<number | null>(null);
  const meetingNotesSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedMeetingIdRef = useRef<string | null>(null);
  const startButtonRef = useRef<View>(null);
  const transcriptPanelRef = useRef<View>(null);
  const suggestionsPanelRef = useRef<View>(null);
  const factCheckPanelRef = useRef<View>(null);
  const explainPanelRef = useRef<View>(null);
  const pastMeetingsButtonRef = useRef<View>(null);
  const contextSectionRef = useRef<View>(null);
  const contextButtonRef = useRef<View>(null);
  const hasLoadedActiveMeetingRef = useRef<string | null>(null);
  const currentSessionIdRef = useRef<string | null>(null);
  const handleReconnectRef = useRef<(() => Promise<void>) | null>(null);

  const [hasVoiceActivity, setHasVoiceActivity] = useState(false);
  const silenceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTranscriptLengthRef = useRef<number>(0);
  const [isConnecting, setIsConnecting] = useState<boolean>(() => !isInitialized);

  const afkDedupeKeysRef = useRef<Set<string>>(new Set());
  const afkTranscriptEntriesRef = useRef<AfkTranscriptEntry[]>([]);
  const isAfkModeRef = useRef(false);
  const afkCommandTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const afkRuntimeRef = useRef<{
    appendAfkEntry: (e: AfkTranscriptEntry) => void;
    onAfkStarted: (data: WebSocketMessage) => void;
    onAfkEnded: (data: WebSocketMessage) => void;
    onAfkSummaryGenerating: () => void;
    onAfkMissedSummary: (data: WebSocketMessage) => void;
  }>({
    appendAfkEntry: () => {},
    onAfkStarted: () => {},
    onAfkEnded: () => {},
    onAfkSummaryGenerating: () => {},
    onAfkMissedSummary: () => {},
  });

  // Keep refs in sync with state
  useEffect(() => {
    queueCardsRef.current = queueCards;
  }, [queueCards]);
  useEffect(() => {
    savedMeetingIdRef.current = savedMeetingId;
  }, [savedMeetingId]);
  useEffect(() => {
    afkTranscriptEntriesRef.current = afkTranscriptEntries;
  }, [afkTranscriptEntries]);
  useEffect(() => {
    isAfkModeRef.current = isAfkMode;
  }, [isAfkMode]);

  const syncSavedDraftIdFromApiResponse = useCallback((response: unknown): string | null => {
    const nextId = extractSavedMeetingIdFromResponse(response);
    if (!nextId) return null;
    if (savedMeetingIdRef.current !== nextId) {
      setSavedMeetingId(nextId);
      savedMeetingIdRef.current = nextId;
    }
    continueResumeSavedIdRef.current = nextId;
    continueResumeSummaryOnlyRef.current = false;
    return nextId;
  }, []);

  const persistLiveMeetingDraft = useCallback(async () => {
    const readStatus = (e: unknown): number | undefined => {
      if (e && typeof e === 'object' && 'status' in e) {
        const s = (e as { status?: number }).status;
        return typeof s === 'number' ? s : undefined;
      }
      return undefined;
    };

    const payload = buildSavedMeetingPayload();
    const summaryTarget = continueResumeSummaryIdRef.current;
    const summaryOnly = continueResumeSummaryOnlyRef.current;
    const savedTarget = continueResumeSavedIdRef.current || savedMeetingIdRef.current;

    const notesBody = {
      meetingNotes: payload.meetingNotes?.trim() ? payload.meetingNotes : ' ',
      meetingNotesImageTranscripts: payload.meetingNotesImageTranscripts ?? [],
    };

    if (savedTarget) {
      try {
        const updateResponse = await meetingApi.updateSavedMeeting(String(savedTarget), payload);
        syncSavedDraftIdFromApiResponse(updateResponse);
      } catch (e: unknown) {
        if (readStatus(e) === 404 && summaryTarget) {
          const createResponse = await meetingApi.createSavedMeeting({
            ...payload,
            meetingId: String(summaryTarget),
          });
          const createdId = syncSavedDraftIdFromApiResponse(createResponse);
          if (!createdId) {
            await meetingApi.updatePastMeetingNotes(summaryTarget, notesBody);
          }
        } else {
          throw e;
        }
      }
      return;
    }

    if (summaryTarget) {
      const createResponse = await meetingApi.createSavedMeeting({
        ...payload,
        meetingId: String(summaryTarget),
      });
      const createdId = syncSavedDraftIdFromApiResponse(createResponse);
      if (!createdId && (summaryOnly || !savedTarget)) {
        // Last-resort fallback to avoid losing notes when continuation clone fails.
        await meetingApi.updatePastMeetingNotes(summaryTarget, notesBody);
      }
      return;
    }

  }, [buildSavedMeetingPayload, syncSavedDraftIdFromApiResponse]);

  const persistLiveMeetingDraftRef = useRef(persistLiveMeetingDraft);
  useEffect(() => {
    persistLiveMeetingDraftRef.current = persistLiveMeetingDraft;
  }, [persistLiveMeetingDraft]);

  /** Create a server saved-meeting row if needed so we can open meeting-details after save. */
  const ensureBackendSavedMeetingId = useCallback(async (): Promise<string | null> => {
    let id = savedMeetingIdRef.current ?? savedMeetingId;
    if (id) return String(id);
    if (isContinueResumeActive()) {
      const sid = continueResumeSavedIdRef.current;
      if (sid) return String(sid);
      const sourceId = continueResumeSummaryIdRef.current;
      if (sourceId) {
        try {
          const payload = buildSavedMeetingPayload();
          const response = await meetingApi.createSavedMeeting({
            ...payload,
            meetingId: String(sourceId),
          });
          const createdId = syncSavedDraftIdFromApiResponse(response);
          if (createdId) return createdId;
        } catch (e) {
          console.warn('ensureBackendSavedMeetingId: continuation create failed', e);
        }
      }
      return null;
    }
    if (finalTranscripts.length === 0) return null;
    try {
      const payload = buildSavedMeetingPayload();
      const response = await meetingApi.createSavedMeeting(payload);
      const newId = extractSavedMeetingIdFromResponse(response);
      if (newId != null && String(newId).trim() !== '') {
        const s = String(newId);
        setSavedMeetingId(s);
        savedMeetingIdRef.current = s;
        return s;
      }
    } catch (e) {
      console.warn('ensureBackendSavedMeetingId: create failed', e);
    }
    return null;
  }, [savedMeetingId, finalTranscripts.length, buildSavedMeetingPayload, syncSavedDraftIdFromApiResponse]);

  const activeMeetingIdRef = useRef<string | null>(null);
  useEffect(() => {
    activeMeetingIdRef.current = activeMeeting?.id ?? null;
  }, [activeMeeting?.id]);

  // Keep isListeningRef and isPausedRef in sync with state
  useEffect(() => {
    isListeningRef.current = isListening;
    isPausedRef.current = isPaused;
  }, [isListening, isPaused]);

  const meetingStartTimeRef = useRef<number | null>(null);
  const totalPausedTimeRef = useRef<number>(0);
  const pausedAtRef = useRef<number | null>(null);
  useEffect(() => {
    meetingStartTimeRef.current = meetingStartTime;
    totalPausedTimeRef.current = totalPausedTime;
    pausedAtRef.current = pausedAt;
  }, [meetingStartTime, totalPausedTime, pausedAt]);

  // Initialize audio service only after auth flow is complete
  // The auth flow will handle the actual initialization
  useEffect(() => {
    // Just set up callbacks, don't initialize yet
    setupAudioCallbacks();
  }, [t]);

  // Check if banner was clicked to return to meeting view
  useFocusEffect(
    useCallback(() => {
      const checkBannerNavigation = async () => {
        try {
          const shouldShowMeeting = await AsyncStorage.getItem('showMeetingFromBanner');
          if (shouldShowMeeting === 'true' && isListening) {
            setForcedShowMain(false); // Show meeting view
            await AsyncStorage.removeItem('showMeetingFromBanner'); // Clear flag
          }
        } catch (error) {
          console.error('Error checking banner navigation:', error);
        }
      };
      
      checkBannerNavigation();
    }, [isListening])
  );

  // Legacy: older builds stored this flag before opening the assessment from home
  useFocusEffect(
    useCallback(() => {
      const checkPersonalityTestFlag = async () => {
        try {
          const shouldShowTest = await AsyncStorage.getItem('showPersonalityTest');
          if (shouldShowTest === 'true') {
            await AsyncStorage.removeItem('showPersonalityTest');
            router.push('/settings/personality-assessment');
          }
        } catch (error) {
          console.error('Error checking personality test flag:', error);
        }
      };

      checkPersonalityTestFlag();
    }, [router])
  );

  // Check if record button was pressed to start listening
  useFocusEffect(
    useCallback(() => {
      const checkStartListeningFlag = async () => {
        try {
          const shouldStartListening = await AsyncStorage.getItem('startListeningFromRecordButton');
          if (shouldStartListening === 'true') {
            await AsyncStorage.removeItem('startListeningFromRecordButton'); // Clear flag
            if (!isListening && !isPaused) {
              const ok = await handleStartListening();
              if (ok) {
                setForcedShowMain(false);
                setShowMeetingView(true);
              }
            }
          }
        } catch (error) {
          console.error('Error checking start listening flag:', error);
        }
      };
      
      checkStartListeningFlag();
      
      // Also set up an interval to check periodically (when already on home tab and user presses mic)
      const interval = setInterval(() => {
        if (!isListening && !isPaused) {
          checkStartListeningFlag();
        }
      }, 100); // Same as toggle so start/pause/resume feel immediate without navigating
      
      return () => clearInterval(interval);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isListening, isPaused])
  );
  
  // Also check immediately when isListening or isPaused changes (in case flag was set)
  useEffect(() => {
    const checkFlag = async () => {
      if (!isListening && !isPaused) {
        try {
          const shouldStartListening = await AsyncStorage.getItem('startListeningFromRecordButton');
          if (shouldStartListening === 'true') {
            await AsyncStorage.removeItem('startListeningFromRecordButton');
            const ok = await handleStartListening();
            if (ok) {
              setForcedShowMain(false);
              setShowMeetingView(true);
            }
          }
        } catch (error) {
          console.error('Error checking start listening flag:', error);
        }
      }
    };
    
    checkFlag();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isListening, isPaused]);


  // Keep showMeetingView in sync with forcedShowMain for tab bar visibility
  useEffect(() => {
    setShowMeetingView(!forcedShowMain); // Show meeting view when forcedShowMain is false (tab bar hidden), hide when true (tab bar visible)
  }, [forcedShowMain]);

// Watch for when user is authenticated and initialize audio service
useEffect(() => {
  
  // If user is authenticated, initialize audio service
  const initAudio = async () => {

    if (user && !isInitialized) {
      try {
      await initializeAudioService();
      
      setIsConnecting(false);
    } catch (error) {
      console.error('Error initializing audio service:', error);
    } finally {
      setIsConnecting(false);
      }
    } else {
      setIsConnecting(false);
    }
  };
  
  initAudio();
}, [user, isInitialized, initializeAudioService]);

  // Reset connection state on logout
  useEffect(() => {
    if (!user) {
      setHasBeenConnectedOnce(false);
      if (wsReconnectTimerRef.current) {
        clearTimeout(wsReconnectTimerRef.current);
        wsReconnectTimerRef.current = null;
      }
      wsReconnectAttemptsRef.current = 0;
    }
  }, [user]);

  // Check if we should show personality profile prompt (only at app start, not when retaking from settings)
  useEffect(() => {
    const checkPersonalityPrompt = async () => {
      console.log('🔍 Checking personality prompt from index.tsx...');
      if (!user?.email) return;
      console.log('🔍 User email:', user?.email);
      try {
        const profileData = await loadProfile(user.email);
        const hasShownPrompt = await AsyncStorage.getItem(PERSONALITY_PROMPT_SHOWN_KEY);
        if (!profileData && !hasShownPrompt) {
          setShowPersonalityPrompt(true);
          await AsyncStorage.setItem(PERSONALITY_PROMPT_SHOWN_KEY, 'true');
        }
      } catch (error) {
        console.error('❌ Error checking personality prompt:', error);
      }
    };
    checkPersonalityPrompt();
  }, [user?.email, loadProfile]);

  // Format timestamp for history rows (locale-aware)
  const formatTimestamp = useCallback(
    (timestamp: string): string => {
      if (timestamp.includes('M')) return timestamp;
      try {
        const date = new Date(timestamp);
        return date.toLocaleTimeString(localeTag, {
          hour: '2-digit',
          minute: '2-digit',
        });
      } catch {
        return timestamp;
      }
    },
    [localeTag]
  );

  // Check for meeting to load when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      const handleFocus = async () => {
        try {
          await refreshContexts();
        } catch (error) {
          console.error('Error refreshing contexts on focus:', error);
        }

        if (!isActive) {
          return;
        }

        const checkForMeetingToLoad = async () => {
          try {
            if (activeMeeting) {
              const meetingId = activeMeeting.id;
              
              if (hasLoadedActiveMeetingRef.current === meetingId) {
                console.log('⏭️ Meeting already loaded, skipping:', meetingId);
                setIsLoadingMeetingFromHistory(false)
                return;
              }
              
              console.log(
                '📂 Found meeting to load from context:',
                activeMeeting.summary?.title ?? activeMeeting.id
              );
              console.log('[active meeting from index]', activeMeeting);
              
              hasLoadedActiveMeetingRef.current = meetingId;

              // Load the meeting
              await loadMeeting(activeMeeting);
            } else {
              hasLoadedActiveMeetingRef.current = null;
            }
          } catch (error) {
            console.error('Error checking for meeting to load:', error);
            hasLoadedActiveMeetingRef.current = null;
            setIsLoadingMeetingFromHistory(false);
          }
        };

        await checkForMeetingToLoad();
      };

      handleFocus();

      return () => {
        isActive = false;
      };
    }, [activeMeeting, refreshContexts, isLoadingMeetingFromHistory])
  );

  // Debug: Log transcript changes
  useEffect(() => {
    if (transcript) {
      console.log('🎯 Transcript state updated:', transcript);
    }
  }, [transcript]);

  // Auto-generate first suggestion when listening starts and we have transcription
  useEffect(() => {
    const shouldGenerateFirstSuggestion = 
      isListening && 
      !hasGeneratedFirstSuggestion && 
      currentTranscriptionText.trim().length > 0 &&
      !currentSuggestion &&
      !isGeneratingSuggestion;

    if (shouldGenerateFirstSuggestion) {
      console.log('🤖 Auto-generating first suggestion...');
      setHasGeneratedFirstSuggestion(true);
      setTimeout(() => generateSuggestion(), 1000);
    }
  }, [isListening, currentTranscriptionText, hasGeneratedFirstSuggestion, currentSuggestion, isGeneratingSuggestion]);

  // Set hasGeneratedFirstSuggestion when we actually receive a suggestion
  useEffect(() => {
    if (currentSuggestion && !hasGeneratedFirstSuggestion) {
      setHasGeneratedFirstSuggestion(true);
    }
  }, [currentSuggestion, hasGeneratedFirstSuggestion]);

  // Reset first suggestion flag when stopping listening
  useEffect(() => {
    if (!isListening) {
      setHasGeneratedFirstSuggestion(false);
    }
  }, [isListening]);

  // Reusable function to save a suggestion
  const handleSaveSuggestion = useCallback((suggestion: typeof currentSuggestion) => {
    if (!suggestion) return;
    
    console.log('💾 Saving suggestion:', suggestion.title);
    setSavedSuggestions(prev => [...prev, suggestion]);
    setUsedTitles(prev => [...prev, suggestion.title]);
    // Immediately clear current suggestion to show loading state
    clearCurrentSuggestion();
    removeSuggestion(suggestion.id);
    // Get next suggestion (from queue or background, or generate new)
    setTimeout(() => getNextSuggestion(), 100);
  }, [clearCurrentSuggestion, removeSuggestion, getNextSuggestion]);

  // Auto-save suggestion after 1 minute
  useEffect(() => {
    // Clear any existing timer when currentSuggestion changes
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }

    // Only set timer if we have a current suggestion and we're listening
    if (currentSuggestion && isListening) {
      autoSaveTimerRef.current = setTimeout(() => {
        console.log('⏰ Auto-save timer triggered for suggestion:', currentSuggestion.title);
        handleSaveSuggestion(currentSuggestion);
        autoSaveTimerRef.current = null;
      }, 180000); // 3 minutes
    }

    // Cleanup function to clear timer on unmount or when suggestion changes
    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
    };
  }, [currentSuggestion, isListening, handleSaveSuggestion]);

  // Live session: create saved meeting when listening starts (backend accepts empty transcripts).
  // Gives `savedMeetingId` early for Ask AI, auto-save, and Enhance notes.
  useEffect(() => {
    // Clear any existing create timer
    if (createSavedMeetingTimerRef.current) {
      console.log('💾 Clearing existing create timer...', createSavedMeetingTimerRef.current);
      clearTimeout(createSavedMeetingTimerRef.current);
      createSavedMeetingTimerRef.current = null;
    }

    const willSchedule =
      isListening &&
      !savedMeetingId &&
      !isPaused &&
      finalTranscripts.length > 0 &&
      !isContinueResumeActive();

    if (willSchedule) {
      //console.log(`💾 Scheduling saved meeting create (${LIVE_SAVED_MEETING_CREATE_DELAY_MS}ms)...`);
      createSavedMeetingTimerRef.current = setTimeout(async () => {
        if (savedMeetingIdRef.current) {
          createSavedMeetingTimerRef.current = null;
          return;
        }
        if (isContinueResumeActive()) {
          createSavedMeetingTimerRef.current = null;
          return;
        }
        try {
          console.log('💾 Creating saved meeting...');
          const payload = buildSavedMeetingPayload();
          console.log('💾 Payload FROM INDEX.TSX:', payload);
          const response = await meetingApi.createSavedMeeting(payload);
          console.log('💾 Saved meeting created FROM INDEX.TSX:', response);
          const meetingId = extractSavedMeetingIdFromResponse(response);
          console.log('💾 Meeting ID FROM INDEX.TSX:', meetingId);
          if (meetingId) {
            setSavedMeetingId(meetingId);
            console.log('✅ Saved meeting created with ID:', meetingId);
          } else {
            console.error('❌ No meeting ID returned from createSavedMeeting');
          }
        } catch (error) {
          console.error('❌ Error creating saved meeting:', error);
        }
        createSavedMeetingTimerRef.current = null;
      }, LIVE_SAVED_MEETING_CREATE_DELAY_MS);
    }

    return () => {
      if (createSavedMeetingTimerRef.current) {
        clearTimeout(createSavedMeetingTimerRef.current);
        createSavedMeetingTimerRef.current = null;
      }
    };
  }, [isListening, isPaused, savedMeetingId, buildSavedMeetingPayload]);

  // Update saved meeting on an interval (5s — closer to desktop SAVE_DEBOUNCE_MS than 20s)
  useEffect(() => {
    // Clear any existing update timer
    if (updateSavedMeetingTimerRef.current) {
      clearInterval(updateSavedMeetingTimerRef.current);
      updateSavedMeetingTimerRef.current = null;
    }

    const hasPersistTarget =
      !!savedMeetingId ||
      !!continueResumeSummaryIdRef.current ||
      !!continueResumeSavedIdRef.current;

    // Update while listening if we have a draft or continue/resume sync target
    if (isListening && hasPersistTarget && !isPaused) {
      console.log('💾 Setting up auto-update timer for saved meeting (every 5 seconds)...');
      
      // Update immediately on first setup
      const updateMeeting = async () => {
        try {
          await persistLiveMeetingDraft();
          console.log('✅ Live meeting draft persisted');
        } catch (error) {
          console.error('❌ Error updating saved meeting:', error);
          // Don't show error to user, just log it
        }
      };

      // Update immediately
      updateMeeting();

      // Then update every 5 seconds
      updateSavedMeetingTimerRef.current = setInterval(() => {
        updateMeeting();
      }, 5000);
    }

    return () => {
      if (updateSavedMeetingTimerRef.current) {
        clearInterval(updateSavedMeetingTimerRef.current);
        updateSavedMeetingTimerRef.current = null;
      }
    };
  }, [isListening, isPaused, savedMeetingId, persistLiveMeetingDraft]);

  // Best-effort flush of draft to server when app leaves foreground (mobile can kill JS before in-flight PUT completes).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (next === 'background' || next === 'inactive') {
        if (!isListeningRef.current) return;
        void (async () => {
          try {
            await persistLiveMeetingDraftRef.current();
            console.log('💾 Live meeting draft flushed on background');
          } catch (e) {
            console.warn('⚠️ Background flush of saved meeting failed:', e);
          }
        })();
      }
    });
    return () => sub.remove();
  }, []);

  // Debounced auto-save of meeting notes (30s after user stops typing)
  useEffect(() => {
    if (meetingNotesSaveTimerRef.current) {
      clearTimeout(meetingNotesSaveTimerRef.current);
      meetingNotesSaveTimerRef.current = null;
    }
    const hasNotesToSave =
      meetingNotes.trim() ||
      resolveMeetingNotesImageTranscriptsForPayload(meetingNotesImageTranscripts, transcriptionNotes).length > 0;
    if (!hasNotesToSave || !isListening || forcedShowMain) return;
    meetingNotesSaveTimerRef.current = setTimeout(async () => {
      meetingNotesSaveTimerRef.current = null;
      const hasTarget =
        savedMeetingIdRef.current ||
        continueResumeSummaryIdRef.current ||
        continueResumeSavedIdRef.current;
      if (!hasTarget) return;
      try {
        await persistLiveMeetingDraft();
        console.log('✅ Meeting notes auto-saved (30s debounce)');
      } catch (e) {
        console.warn('⚠️ Notes auto-save failed:', e);
      }
    }, 30000);
    return () => {
      if (meetingNotesSaveTimerRef.current) {
        clearTimeout(meetingNotesSaveTimerRef.current);
        meetingNotesSaveTimerRef.current = null;
      }
    };
  }, [
    meetingNotes,
    meetingNotesImageTranscripts,
    transcriptionNotes,
    isListening,
    forcedShowMain,
    persistLiveMeetingDraft,
  ]);

  // Load data from local storage on app start
  useEffect(() => {
    const clearInitialSessionData = async () => {
      if (hasClearedInitialSessionRef.current) {
        return;
      }

      hasClearedInitialSessionRef.current = true;

      try {
        setTranscripts([]);
        setFinalTranscripts([]);
        setFullTranscript([]);
        setQueueCards([]);
        setLoadedSuggestions([]);
        setSavedSuggestions([]);
        setHasGeneratedFirstSuggestion(false);
        setFactCheckHistory([]);
        setExplainHistory([]);
        setSuggestionsSubTab('current');
        setFactCheckSubTab('current');
        setExplainSubTab('current');
        setActiveTab('transcript');
        setCurrentTranscriptIndex(-1);
        setSpeakersSpoken(new Set());
        setUsedTitles([]);
        pendingRequestsRef.current = 0;
        lastFinalTranscript.current = '';
        clearFactCheck();
        clearExplain();

        // Clear selected context from global context
        setSelectedContextId('');
        
        await AsyncStorage.multiRemove([
          'finalTranscripts',
          'fullTranscript',
          'queueCards',
          'speakersSpoken',
          'usedTitles',
          'factCheckHistory',
          'explainHistory'
        ]);

      } catch (error) {
        console.error('❌ Failed to clear previous session data on initial load:', error);
      }
    };

    clearInitialSessionData();
  }, [clearExplain, clearFactCheck]);

  // Save finalTranscripts to local storage
  useEffect(() => {
    const saveFinalTranscripts = async () => {
      if (finalTranscripts.length > 0) {
        try {
          await AsyncStorage.setItem('finalTranscripts', JSON.stringify(finalTranscripts));
          console.log('💾 Saved finalTranscripts to storage:', finalTranscripts.length, 'items');
        } catch (error) {
          console.error('❌ Error saving finalTranscripts:', error);
        }
      }
    };

    saveFinalTranscripts();
  }, [finalTranscripts]);

  // Save fullTranscript to local storage
  useEffect(() => {
    const saveFullTranscript = async () => {
      if (fullTranscript.length > 0) {
        try {
          await AsyncStorage.setItem('fullTranscript', JSON.stringify(fullTranscript));
        } catch (error) {
          console.error('❌ Error saving fullTranscript:', error);
        }
      }
    };

    saveFullTranscript();
  }, [fullTranscript]);

  // Save queueCards to local storage
  useEffect(() => {
    const saveQueueCards = async () => {
      if (queueCards.length > 0) {
        try {
          await AsyncStorage.setItem('queueCards', JSON.stringify(queueCards));
        } catch (error) {
          console.error('❌ Error saving queueCards:', error);
        }
      }
    };

    saveQueueCards();
  }, [queueCards]);

  // Save speakersSpoken to local storage
  useEffect(() => {
    const saveSpeakersSpoken = async () => {
      if (speakersSpoken.size > 0) {
        try {
          await AsyncStorage.setItem('speakersSpoken', JSON.stringify(Array.from(speakersSpoken)));
        } catch (error) {
          console.error('❌ Error saving speakersSpoken:', error);
        }
      }
    };

    saveSpeakersSpoken();
  }, [speakersSpoken]);

  // Save usedTitles to local storage
  useEffect(() => {
    const saveUsedTitles = async () => {
      if (usedTitles.length > 0) {
        try {
          await AsyncStorage.setItem('usedTitles', JSON.stringify(usedTitles));
        } catch (error) {
          console.error('❌ Error saving usedTitles:', error);
        }
      }
    };

    saveUsedTitles();
  }, [usedTitles]);

  // Voice activity: use live transcript (real-time) + final transcripts, with a short silence threshold for fluid animation
  const VOICE_SILENCE_MS = 1400; // After this ms without new speech signal, consider silence (more responsive than 3.5s)
  useEffect(() => {
    const finalCount = finalTranscripts?.length ?? 0;
    const hasLiveSpeech = transcript.trim().length > 0; // Live/partial transcript = someone speaking right now
    const finalCountIncreased = finalCount > lastTranscriptLengthRef.current;

    if (hasLiveSpeech || finalCountIncreased) {
      setHasVoiceActivity(true);
      if (finalCountIncreased) lastTranscriptLengthRef.current = finalCount;
      if (silenceTimeoutRef.current) clearTimeout(silenceTimeoutRef.current);
      silenceTimeoutRef.current = setTimeout(() => {
        silenceTimeoutRef.current = null;
        setHasVoiceActivity(false);
      }, VOICE_SILENCE_MS);
    }
    return () => {
      if (silenceTimeoutRef.current) {
        clearTimeout(silenceTimeoutRef.current);
        silenceTimeoutRef.current = null;
      }
    };
  }, [transcript, finalTranscripts]);  

  const setupAudioCallbacks = () => {
    // Set up audio service callbacks
    let connectionTimeout: number | null = null;
    audioRecordingService.setCallbacks({
      onConnectionChange: (connected: boolean) => {
        // If connected, update immediately
        if (connected) {
          if (connectionTimeout) {
            clearTimeout(connectionTimeout);
            connectionTimeout = null;
          }
          setHasBeenConnectedOnce(true);
          setIsConnected(true);
        } else {
          // If disconnected, wait 2 seconds before updating state
          connectionTimeout = setTimeout(() => {
            setIsConnected(false);
            console.log('⚠️ WebSocket disconnected - service will attempt to reconnect');
          }, 2000);
        }
      },
      onListeningChange: (listening: boolean) => {
        // Only update isListening if we're not in a paused state
        // This prevents the "Start" button from showing when paused
        if (!isPaused) {
          // Not paused, so update isListening normally
          setIsListening(listening);
          if (!listening) {
            deactivateKeepAwake();
          } else {
            activateKeepAwake();
          }
        } else if (listening) {
          // Resuming from pause
          setIsListening(true);
          activateKeepAwake();
        }
        // When paused, keep isListening true even if callback says false
      },
      onTranscriptUpdate: (newTranscript: string) => {
        console.log('🎯 Transcript callback received:', newTranscript);
        setTranscript(newTranscript);
      },
      onFinalTranscript: (finalTranscript: { speaker: number; text: string; confidence: number; timestamp: string }) => {

        //Added to avoid race condition where transcript is received after session is stopped
        //Prevents dirty data from past session 
        if (!currentSessionIdRef.current) {
          console.log('🚫 Ignoring transcript - no active session');
          return;
        }

        const ft = finalTranscript as {
          speaker: number;
          text: string;
          confidence: number;
          timestamp: string;
          afkActive?: boolean;
        };
        if (ft.afkActive) {
          afkRuntimeRef.current.appendAfkEntry({
            timestamp: String(ft.timestamp),
            speaker: ft.speaker,
            text: String(ft.text).trim(),
          });
        }
        
        console.log('✅ Transcript accepted for session:', currentSessionIdRef.current);
        console.log('🎯 Final transcript callback received:', finalTranscript);
        console.log('� Current session ID:', currentSessionIdRef.current);
        const startTime = meetingStartTimeRef.current;
        const totalPaused = totalPausedTimeRef.current;
        const nowPausedAt = isPausedRef.current ? pausedAtRef.current : null;
        const elapsedSeconds = parseTimestampToElapsedSeconds(
          finalTranscript.timestamp,
          startTime,
          totalPaused,
          nowPausedAt
        );
        setFinalTranscripts(prev => {
          if (prev.length > 0) {
            const lastItem = prev[prev.length - 1];
            if (hasOnlyOneWord(lastItem.text)) {
              // Merge new text with previous entry
              const mergedText = `${lastItem.text} ${finalTranscript.text}`.trim();
              const mergedItem: TranscriptItem = {
                ...lastItem,
                text: mergedText,
                timestamp: finalTranscript.timestamp,
                elapsedSeconds: elapsedSeconds ?? lastItem.elapsedSeconds
              };
              const updated = [...prev.slice(0, -1), mergedItem];
              console.log('🎯 Merged transcript with previous single-word entry:', mergedItem);
              console.log('🎯 Final transcripts updated:', updated.length, 'items');
              // Set the latest transcript as current
              setCurrentTranscriptIndex(updated.length - 1);
              return updated;
            }
          }
          
          const newItem: TranscriptItem = {
            ...finalTranscript,
            elapsedSeconds: elapsedSeconds ?? undefined
          };
          const updated = [...prev, newItem];
          console.log('🎯 Final transcripts updated:', updated.length, 'items');
          // Set the latest transcript as current
          setCurrentTranscriptIndex(updated.length - 1);
          return updated;
        });
      },
      onSessionOpened: () => {
        // Don't clear transcripts on session open to preserve stored data
        // Only clear when explicitly requested via clearSession()
      },
      onError: (errorMessage: string) => {
        const error = parseAudioError(errorMessage) ?? fallbackAudioError(errorMessage);
        const translated = getTranslatedAudioErrorDisplay(error, t);
        setError('');
        setErrorIcon(null);
        const openAppSettings = () => {
          RNLinking.openSettings().catch(() => {
            showAppAlert(t('alerts.unableToOpenSettings'), t('alerts.micAndroidEnableInSettings'), [{ text: t('common.continue') }], { icon: <AudioLinesIcon size={44} color="#FFFFFF" /> });
          });
        };
        const buttons =
          error.type === AudioErrorType.MIC_PERMISSION_DENIED
            ? [
                { text: t('alerts.openSettings'), onPress: openAppSettings },
                {
                  text: t('common.cancel'),
                  style: 'cancel' as const,
                  onPress: () => {
                    setError('');
                    setErrorIcon(null);
                  },
                },
              ]
            : translated.action === 'restart'
              ? [
                  {
                    text: t('alerts.restartConversation'),
                    onPress: () => {
                      setError('');
                      setErrorIcon(null);
                      handleReconnectRef.current?.();
                    },
                  },
                ]
              : [{ text: t('common.continue'), onPress: () => { setError(''); setErrorIcon(null); } }];
        showAppAlert(translated.title, translated.message, buttons, {
          icon: <AudioLinesIcon size={44} color="#FFFFFF" />,
        });
      },
      onAfkWebSocketMessage: (msg: Record<string, unknown>) => {
        if (afkCommandTimeoutRef.current) {
          clearTimeout(afkCommandTimeoutRef.current);
          afkCommandTimeoutRef.current = null;
        }
        const data = msg as unknown as WebSocketMessage;
        switch (data.type) {
          case 'afk_started':
            afkRuntimeRef.current.onAfkStarted(data);
            break;
          case 'afk_ended':
            afkRuntimeRef.current.onAfkEnded(data);
            break;
          case 'afk_summary_generating':
            afkRuntimeRef.current.onAfkSummaryGenerating();
            break;
          case 'afk_missed_summary':
            afkRuntimeRef.current.onAfkMissedSummary(data);
            break;
          case 'afk_transcript_entry': {
            const raw = data.entry;
            if (raw && typeof raw === 'object') {
              const en = raw as Record<string, unknown>;
              const ts = en.timestamp != null ? String(en.timestamp) : '';
              const txt = en.text != null ? String(en.text).trim() : '';
              if (ts && txt) {
                const sp = en.speaker;
                const speakerNum =
                  typeof sp === 'number'
                    ? sp
                    : sp != null && String(sp).trim() !== '' && !Number.isNaN(Number(sp))
                      ? Number(sp)
                      : null;
                afkRuntimeRef.current.appendAfkEntry({
                  timestamp: ts,
                  speaker: speakerNum,
                  text: txt,
                });
              }
            }
            break;
          }
          default:
            break;
        }
      },
    });
  };
/*
  const initializeAudioService = async () => {
    try {
      setError('');
      setIsInitializing(true);
      setLoadingProgress(0);
      setCurrentLoadingStep(0);
      
      const steps = [
        "Connecting to server...",
        "Establishing secure connection...",
        "Preparing transcription engine...",
        "Finalizing setup..."
      ];
      
      // Step 1: Connecting to server
      setCurrentLoadingStep(0);
      setLoadingProgress(20);
      await new Promise(resolve => setTimeout(resolve, 800));
      
      // Step 2: Establishing connection
      setCurrentLoadingStep(1);
      setLoadingProgress(40);
      await new Promise(resolve => setTimeout(resolve, 600));
      
      // Step 3: Preparing transcription engine
      setCurrentLoadingStep(2);
      setLoadingProgress(60);
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // Step 3: Preparing transcription
      setCurrentLoadingStep(2);
      setLoadingProgress(70);
      await new Promise(resolve => setTimeout(resolve, 400));
      
      // Step 4: Final connection
      setCurrentLoadingStep(3);
      setLoadingProgress(90);
      
      // Stop any existing recording session (e.g., after hot reload)
      // to ensure clean state
      try {
        await audioRecordingService.stopListening();
        setIsListening(false);
        setIsPaused(false);
        deactivateKeepAwake();
      } catch (error) {
        // No existing session to clean up
      }
      
      // Initialize audio service without blocking on WebSocket connection
      const platformInfo = audioRecordingService.getPlatformInfo();
      
      // Try to initialize app connection but don't block initialization
      try {
        await audioRecordingService.initializeAppConnection();
      } catch (error) {
        // Don't throw error, just continue
      }
      
      // Complete
      setLoadingProgress(100);
      await new Promise(resolve => setTimeout(resolve, 300));
      
      setIsInitialized(true);
      setIsInitializing(false);
      
    } catch (error) {
      console.log('⚠️ Audio service initialization failed, but continuing...');
      // Still mark as initialized so the app can work without server connection
      setIsInitialized(true);
      setIsInitializing(false);
      setIsLoadingMeeting(false);
      await AsyncStorage.removeItem('isLoadingMeetingFromHistory');
    }
  };
*/
  // Audio control handlers
  const handleStartListening = async (): Promise<boolean> => {
    try {
      if (isListening) {
        console.log('Already listening - UI already synced');
        return true;
      }

      setError('');
      setErrorIcon(null);
      setShowMeetingEndModal(false);
      setMeetingEndMode('actions');
      setHasGeneratedFirstSuggestion(false);
      clearCurrentSuggestion();

      // Android: mic must be granted before any session id or recording (main)
      if (Platform.OS === 'android') {
        const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
        if (result !== PermissionsAndroid.RESULTS.GRANTED) {
          if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
            showAppAlert(
              t('alerts.microphoneAccessRequired'),
              t('alerts.micAndroidEnableInSettings'),
              [
                { text: t('alerts.openSettings'), onPress: () => Linking.openSettings().catch(() => {}) },
                { text: t('common.cancel'), style: 'cancel' as const, onPress: () => {} },
              ],
              { icon: <AudioLinesIcon size={44} color="#FFFFFF" /> }
            );
          } else {
            showAppAlert(
              t('alerts.microphoneAccessRequired'),
              t('alerts.micAndroidAllowAccess'),
              [
                { text: t('alerts.openSettings'), onPress: () => Linking.openSettings().catch(() => {}) },
                { text: t('common.cancel'), style: 'cancel' as const, onPress: () => {} },
              ],
              { icon: <AudioLinesIcon size={44} color="#FFFFFF" /> }
            );
          }
          return false;
        }
      }

      console.log('🚀 START RECORDING BUTTON CLICKED');

      try {
        await audioRecordingService.startListening();
        // Only after successful start: session id + UI (old branch); onListeningChange may also update listening state
        setHasVoiceActivity(false);
        lastTranscriptLengthRef.current = 0;
        const newSessionId = `session-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        currentSessionIdRef.current = newSessionId;
        console.log('🆔 [NEW SESSION ID] New session started:', newSessionId);
        setIsListening(true);
        setIsPaused(false);
        activateKeepAwake();
        console.log('✅ Successfully started listening');
        return true;
      } catch (error: any) {
        const errorMsg = error?.message?.toLowerCase() || error?.toString()?.toLowerCase() || '';
        if (errorMsg.includes('already')) {
          console.log('⚠️ Service was already listening, UI state now synced');
          return true;
        }
        if (errorMsg.includes('permission') || errorMsg.includes('microphone') || errorMsg.includes('mic_permission_denied')) {
          setIsListening(false);
          setIsPaused(false);
          deactivateKeepAwake();
          return false;
        }
        console.error('❌ Failed to start listening:', error);
        setIsListening(false);
        setIsPaused(false);
        deactivateKeepAwake();
        throw error;
      }
    } catch (error) {
      console.error('Error starting listening:', error);
      setErrorIcon(<AudioLinesIcon size={44} color="#FFFFFF" />);
      setError(t('alerts.failedToStartListeningGeneric'));
      setIsListening(false);
      setIsPaused(false);
      deactivateKeepAwake();
      return false;
    }
  };

  const closeMeetingEndModal = () => {
    setShowMeetingEndModal(false);
    setMeetingEndMode('actions');
  };

  // Llamar solo cuando el usuario descarta el modal (X o tap fuera), no cuando elige una acción
  const dismissMeetingEndModal = () => {
    setShowMeetingEndModal(false);
    setMeetingEndMode('actions');
    if (isPaused) {
      setIsListening(true);
      setIsPaused(false);
      audioRecordingService.startListening().catch((e: unknown) => {
        console.error('Error resuming on modal dismiss:', e);
      });
    }
  };

  const dismissMeetingPreferredTitleSheet = () => {
    setShowMeetingPreferredTitleSheet(false);
    setMeetingPreferredTitleDraft('');
    if (isPaused) {
      setIsListening(true);
      setIsPaused(false);
      audioRecordingService.startListening().catch((e: unknown) => {
        console.error('Error resuming on preferred title sheet dismiss:', e);
      });
    }
  };

  const handleMeetingPreferredTitleBack = () => {
    setShowMeetingPreferredTitleSheet(false);
    setMeetingPreferredTitleDraft('');
    setMeetingEndMode('actions');
    setShowMeetingEndModal(true);
  };

  const handleStopListening = async () => {
    try {
      if (finalTranscripts.length === 0) {
        // No final transcript: end meeting directly (old behavior)
        console.log('🛑 Done with no final transcript – ending meeting directly');
        await stopListening();
        const draftIdEarlyEnd =
          savedMeetingId ??
          continueResumeSavedIdRef.current ??
          savedMeetingIdRef.current ??
          null;
        if (draftIdEarlyEnd) {
          try {
            await meetingApi.deleteSavedMeeting(String(draftIdEarlyEnd));
            setSavedMeetingId(null);
          } catch (err: unknown) {
            console.error('Error deleting saved meeting:', err);
          }
        }
        setForcedShowMain(true);
        await clearSession();
        void loadRecentMeetings();
        return;
      }
      // Has final transcript: pause and show modal (current behavior)
      console.log('🛑 Done = pausar (como Pause); solo acción en modal llama stopListening');
      setIsPaused(true);
      setIsListening(true);
      await audioRecordingService.stopListening();

      setMeetingEndMode('actions');
      setShowMeetingEndModal(true);
      setForcedShowMain(true);
    } catch (error) {
      console.error('Error stopping listening:', error);
      setErrorIcon(<AudioLinesIcon size={44} color="#FFFFFF" />);
      setError(t('alerts.failedToStopListeningGeneric'));
    }
  };


  const handleDiscardMeeting = () => {
    setMeetingEndMode('confirmDiscard');
  };

  const handleCancelDiscard = () => {
    setMeetingEndMode('actions');
  };


  const handleConfirmDiscardMeeting = async () => {
    console.log('🗑️ Discarding meeting – acción confirmada, llamando stopListening');
    closeMeetingEndModal();
    await stopListening();
    currentSessionIdRef.current = null;

    const draftIdToDiscard =
      savedMeetingId ??
      continueResumeSavedIdRef.current ??
      savedMeetingIdRef.current ??
      null;

    if (draftIdToDiscard) {
      try {
        await meetingApi.deleteSavedMeeting(String(draftIdToDiscard));
        console.log('🗑️ Deleted saved meeting:', draftIdToDiscard);
        setSavedMeetingId(null);
      } catch (error) {
        console.error('❌ Error deleting saved meeting:', error);
      }
    }

    setForcedShowMain(true);
    await clearSession();
    void loadRecentMeetings();
    console.log('✅ Recording stopped');
  };

  const closeSummaryModal = useCallback(() => {
    summaryStreamAbortRef.current?.abort();
    summaryStreamAbortRef.current = null;
    setShowSummaryModal(false);
    setShowSummaryShareSheet(false);
    setShowEnhanceNotesSheet(false);
    setSummaryError(null);
    setGeneratedSummary(null);
    setIsGeneratingSummary(false);
    setSummaryActiveTab('summary');
    void loadRecentMeetings();
  }, [loadRecentMeetings]);

  // Android back button closes summary screen
  useEffect(() => {
    if (!showSummaryModal) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeSummaryModal();
      return true;
    });
    return () => sub.remove();
  }, [showSummaryModal, closeSummaryModal]);

  const handleToggleActionItem = useCallback(async (item: any, index: number) => {
    const meetingId = effectiveSummaryMeetingId;
    if (!meetingId) return;
    const itemId = item._id ?? item.id ?? index;
    const completed = !(item.completed ?? false);
    const prevSummary = generatedSummary;
    setGeneratedSummary((prev: any) => {
      if (!prev?.summary?.action_items) return prev;
      const updated = [...prev.summary.action_items];
      updated[index] = { ...updated[index], completed };
      return { ...prev, summary: { ...prev.summary, action_items: updated } };
    });
    try {
      const res = await meetingApi.updateActionItem(meetingId, itemId, completed);
      if (res.data?.actionItem) {
        setGeneratedSummary((prev: any) => {
          if (!prev?.summary?.action_items) return prev;
          const updated = [...prev.summary.action_items];
          updated[index] = { ...updated[index], ...res.data.actionItem };
          return { ...prev, summary: { ...prev.summary, action_items: updated } };
        });
      }
    } catch (e) {
      console.error('Failed to toggle action item:', e);
      setGeneratedSummary(prevSummary);
    }
  }, [effectiveSummaryMeetingId]);

  const handleEnhanceNotesPromptConfirm = useCallback(
    async (prompt: SummaryPrompt) => {
      const meetingId = pastMeetingIdForSummaryFeatures;
      const notesText =
        (generatedSummary?.meetingNotes ?? '').trim() ||
        summaryUserNotesForDisplay.trim() ||
        summaryTranscriptionNotesForDisplay.trim();
      const hasModusNotesForEnhanceFlow =
        !!String(summaryModusFormattedAI).trim() || summaryModusPromptHistory.length > 0;
      if (!meetingId) {
        showAppAlert(
          t('premium.almostThere'),
          t('premium.continueAndSave'),
          [{ text: t('common.gotIt') }],
          { icon: <Sparkles size={48} color="#0D9488" /> }
        );
        return;
      }
      if (!notesText && !hasModusNotesForEnhanceFlow) {
        showAppAlert(t('askAI.notesRequired'), t('askAI.addMeetingNotesBeforeEnhancing'), [{ text: t('common.ok') }]);
        return;
      }
      setIsRegeneratingFormattedNotes(true);
      try {
        const { formattedPromptNotesHistory } = await meetingApi.regenerateFormatNotes(
          meetingId,
          prompt._id,
          uiLanguage
        );
        setGeneratedSummary((prev: any) => {
          if (!prev) return prev;
          return { ...prev, formattedPromptNotesHistory };
        });
      } catch (e) {
        console.error('Failed to regenerate formatted notes:', e);
        showAppAlert(
          t('alerts.enhanceFailed'),
          e instanceof Error ? e.message : t('alerts.enhanceFailedGeneric'),
          [{ text: t('common.ok') }]
        );
      } finally {
        setIsRegeneratingFormattedNotes(false);
      }
    },
    [
      pastMeetingIdForSummaryFeatures,
      generatedSummary,
      summaryUserNotesForDisplay,
      summaryTranscriptionNotesForDisplay,
      summaryModusFormattedAI,
      summaryModusPromptHistory,
      t,
      uiLanguage,
    ]
  );

  const handleViewSummary = async (summaryPromptId?: string, preferredTitleOverride?: string) => {
    console.log('📝 Generating past meeting summary – acción confirmada, llamando stopListening');
    setShowMeetingPreferredTitleSheet(false);
    closeMeetingEndModal();
    await stopListening();
    let summaryPayload = buildSummaryPayload();
    const trimmedPreferred = preferredTitleOverride?.trim();
    if (trimmedPreferred) {
      summaryPayload = { ...summaryPayload, preferredTitle: trimmedPreferred };
    }
    setSummaryActiveTab('summary');
    setSummaryError(null);
    setShowSummaryModal(true);
    setIsGeneratingSummary(true);
    setGeneratedSummary(
      createPastMeetingSummaryShell({
        meetingNotes,
        transcriptionNotes,
        meetingNotesImages,
        meetingNotesImageTranscripts: resolveMeetingNotesImageTranscriptsForPayload(
          meetingNotesImageTranscripts,
          transcriptionNotes
        ),
      })
    );
    console.log('🔍 Meeting notes:', meetingNotes);
    console.log('🔍 Saved meeting ID:', savedMeetingId);

    // Ensure we have a saved meeting ID (create if timer was cleared before 5s)
    let effectiveMeetingId =
      savedMeetingId ??
      continueResumeSavedIdRef.current ??
      savedMeetingIdRef.current ??
      null;
    if (!effectiveMeetingId && finalTranscripts.length > 0 && !isContinueResumeActive()) {
      try {
        const payload = buildSavedMeetingPayload();
        const response = await meetingApi.createSavedMeeting(payload);
        effectiveMeetingId = extractSavedMeetingIdFromResponse(response);
        if (effectiveMeetingId) {
          const sid = String(effectiveMeetingId);
          setSavedMeetingId(sid);
          savedMeetingIdRef.current = sid;
          console.log('✅ Created saved meeting on-demand before summary:', sid);
        }
      } catch (e) {
        console.warn('⚠️ On-demand create before summary failed:', e);
      }
    }

    const hasNotesPayload =
      meetingNotes.trim() ||
      resolveMeetingNotesImageTranscriptsForPayload(meetingNotesImageTranscripts, transcriptionNotes)
        .length > 0;
    if (hasNotesPayload || isContinueResumeActive()) {
      try {
        await persistLiveMeetingDraft();
        console.log('✅ Meeting draft persisted before summary generation');
      } catch (e) {
        console.warn('⚠️ Persist before summary failed:', e);
      }
    }

    const savedDraftIdToDelete =
      (effectiveMeetingId != null && String(effectiveMeetingId).trim() !== ''
        ? String(effectiveMeetingId)
        : null) ??
      continueResumeSavedIdRef.current ??
      savedMeetingIdRef.current ??
      null;
    if (savedDraftIdToDelete && !isContinueFromExistingMeetingSummary()) {
      try {
        await meetingApi.deleteSavedMeeting(String(savedDraftIdToDelete));
        console.log('🗑️ Deleted saved meeting draft before summary:', savedDraftIdToDelete);
        setSavedMeetingId(null);
        if (
          continueResumeSavedIdRef.current &&
          String(continueResumeSavedIdRef.current) === String(savedDraftIdToDelete)
        ) {
          continueResumeSavedIdRef.current = null;
        }
        if (savedMeetingIdRef.current === String(savedDraftIdToDelete)) {
          savedMeetingIdRef.current = null;
        }
      } catch (error) {
        console.error('❌ Error deleting saved meeting:', error);
        // Don't block the summary generation if delete fails
      }
    }

    const routeSavedId =
      continueResumeSavedIdRef.current ||
      savedMeetingIdRef.current ||
      (effectiveMeetingId ? String(effectiveMeetingId) : undefined);

    // Include notes, savedMeetingId, and summaryPromptId in summary payload for backend
    const resumePastMeetingId = continueResumeSummaryIdRef.current;
    const storePayload = {
      ...summaryPayload,
      meetingNotes,
      meetingNotesImages,
      meetingNotesImageTranscripts: resolveMeetingNotesImageTranscriptsForPayload(
        meetingNotesImageTranscripts,
        transcriptionNotes
      ),
      savedMeetingId: routeSavedId ?? undefined,
      ...(resumePastMeetingId ? { meetingId: resumePastMeetingId } : {}),
      ...(isContinueFromExistingMeetingSummary()
        ? { continueFromExistingMeetingSummary: true }
        : {}),
      ...(summaryPromptId && { summaryPromptId }),
    };

    const applyPersistedSummaryEvent = (evt: Record<string, unknown>) => {
      const inner = evt.data;
      const base: Record<string, unknown> =
        inner != null && typeof inner === 'object'
          ? { ...(inner as Record<string, unknown>) }
          : { ...evt };
      base.meetingNotesUser = meetingNotes;
      base.meetingNotesTranscription = transcriptionNotes;
      const sum = base.summary as Record<string, unknown> | undefined;
      const rawHist = base.formattedPromptNotesHistory ?? sum?.formattedPromptNotesHistory;
      if (rawHist !== undefined) {
        base.formattedPromptNotesHistory = normalizeFormattedPromptNotesHistory(rawHist);
      }
      return base;
    };

    try {
      const shell = createPastMeetingSummaryShell({
        meetingNotes,
        transcriptionNotes,
        meetingNotesImages,
        meetingNotesImageTranscripts: storePayload.meetingNotesImageTranscripts as unknown[],
      });

      const runFallbackStore = async () => {
        const response = await meetingApi.storePastMeetingSummary(storePayload, uiLanguage);
        const data = response.data ?? response;

        if (data?.summary) {
          setGeneratedSummary({
            ...data,
            meetingNotesUser: meetingNotes,
            meetingNotesTranscription: transcriptionNotes,
          });
          await clearSession();
          console.log('✅ Meeting summary stored successfully (sync)');
        } else {
          const pollMeetingId = data?.id ?? data?._id ?? data?.meetingId;
          if (!pollMeetingId) {
            setSummaryError('Invalid response: no meeting ID received');
            setIsGeneratingSummary(false);
            return;
          }
          const POLL_INTERVAL_MS = 3000;
          const POLL_TIMEOUT_MS = 180000;
          let elapsed = 0;
          let resolved = false;
          while (!resolved && elapsed < POLL_TIMEOUT_MS) {
            await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
            elapsed += POLL_INTERVAL_MS;
            try {
              const statusRes = await meetingApi.getMeetingStatus(pollMeetingId);
              if (statusRes.status === 'ready' && statusRes.data) {
                const merged: Record<string, unknown> = {
                  id: pollMeetingId,
                  _id: pollMeetingId,
                  ...data,
                  ...statusRes.data,
                  summary: statusRes.data.summary ?? data?.summary ?? {},
                  meetingNotes: statusRes.data.meetingNotes ?? data?.meetingNotes,
                  speakerLabels: statusRes.data.speakerLabels ?? data?.speakerLabels ?? {},
                  meetingNotesUser: meetingNotes,
                  meetingNotesTranscription: transcriptionNotes,
                };
                const rawHist =
                  statusRes.data.formattedPromptNotesHistory ??
                  (statusRes.data.summary as { formattedPromptNotesHistory?: unknown } | undefined)
                    ?.formattedPromptNotesHistory ??
                  data?.formattedPromptNotesHistory ??
                  (data?.summary as { formattedPromptNotesHistory?: unknown } | undefined)
                    ?.formattedPromptNotesHistory;
                if (rawHist !== undefined) {
                  merged.formattedPromptNotesHistory = normalizeFormattedPromptNotesHistory(rawHist);
                }
                setGeneratedSummary(merged);
                resolved = true;
                await clearSession();
                console.log('✅ Meeting summary ready (async poll)');
              } else if (statusRes.status === 'failed') {
                setSummaryError('Summary generation failed. Please try again.');
                resolved = true;
              }
            } catch (pollErr) {
              console.warn('Poll error:', pollErr);
            }
          }
          if (!resolved) {
            setSummaryError(
              'Summary is still generating on the server (this can take a few minutes). Check Past Meetings — it will appear when ready — or try again from there.'
            );
          }
        }
      };

      summaryStreamAbortRef.current?.abort();
      const controller = new AbortController();
      summaryStreamAbortRef.current = controller;

      let persistedReceived = false;

      await meetingApi.streamPastMeetingSummaryStore(
        storePayload,
        uiLanguage,
        {
          onEvent: (evt) => {
            if (controller.signal.aborted) return;
            const kind = pastSummarySseKind(evt);
            if (kind === 'persisted') {
              persistedReceived = true;
              setGeneratedSummary(applyPersistedSummaryEvent(evt));
              void clearSession();
              setIsGeneratingSummary(false);
              return;
            }
            setGeneratedSummary((prev: Record<string, unknown> | null) =>
              mergePastSummarySseEvent((prev ?? shell) as Record<string, unknown>, evt) as unknown
            );
          },
          onDone: () => {},
          onError: (msg) => {
            console.warn('⚠️ Past meeting summary stream error:', msg);
          },
        },
        controller.signal
      );

      summaryStreamAbortRef.current = null;

      if (controller.signal.aborted) {
        return;
      }

      if (!persistedReceived) {
        console.warn('⚠️ Summary stream ended without persisted event; falling back to REST');
        await runFallbackStore();
      }
    } catch (error) {
      console.error('❌ Error storing meeting summary:', error);
      setSummaryError(error instanceof Error ? error.message : 'Failed to generate meeting summary');
    } finally {
      setIsGeneratingSummary(false);
    }
  };

  const handleConfirmMeetingPreferredTitleSummary = () => {
    const trimmed = meetingPreferredTitleDraft.trim();
    setMeetingPreferredTitleDraft('');
    setShowMeetingPreferredTitleSheet(false);
    void handleViewSummary(undefined, trimmed ? trimmed : undefined);
  };

  const handleShareSummaryEmail = async (summaryPromptId?: string) => {
    console.log('📧 Generating and emailing past meeting summary – acción confirmada, llamando stopListening');
    closeMeetingEndModal();
    await stopListening();
    const summaryPayload = buildSummaryPayload();

    setSummaryActiveTab('summary');
    setSummaryError(null);
    setShowSummaryModal(true);
    setIsGeneratingSummary(true);
    setGeneratedSummary(
      createPastMeetingSummaryShell({
        meetingNotes,
        transcriptionNotes,
        meetingNotesImages,
        meetingNotesImageTranscripts: resolveMeetingNotesImageTranscriptsForPayload(
          meetingNotesImageTranscripts,
          transcriptionNotes
        ),
      })
    );

    let effectiveMeetingId =
      savedMeetingId ??
      continueResumeSavedIdRef.current ??
      savedMeetingIdRef.current ??
      null;
    if (!effectiveMeetingId && finalTranscripts.length > 0 && !isContinueResumeActive()) {
      try {
        const payload = buildSavedMeetingPayload();
        const response = await meetingApi.createSavedMeeting(payload);
        effectiveMeetingId = extractSavedMeetingIdFromResponse(response);
        if (effectiveMeetingId) {
          const sid = String(effectiveMeetingId);
          setSavedMeetingId(sid);
          savedMeetingIdRef.current = sid;
          console.log('✅ Created saved meeting on-demand before email summary:', sid);
        }
      } catch (e) {
        console.warn('⚠️ On-demand create before email summary failed:', e);
      }
    }

    const hasNotesPayloadEmail =
      meetingNotes.trim() ||
      resolveMeetingNotesImageTranscriptsForPayload(meetingNotesImageTranscripts, transcriptionNotes)
        .length > 0;
    if (hasNotesPayloadEmail || isContinueResumeActive()) {
      try {
        await persistLiveMeetingDraft();
        console.log('✅ Meeting draft persisted before email summary');
      } catch (e) {
        console.warn('⚠️ Persist before email summary failed:', e);
      }
    }

    const savedDraftIdToDeleteEmail =
      (effectiveMeetingId != null && String(effectiveMeetingId).trim() !== ''
        ? String(effectiveMeetingId)
        : null) ??
      continueResumeSavedIdRef.current ??
      savedMeetingIdRef.current ??
      null;
    if (savedDraftIdToDeleteEmail && !isContinueFromExistingMeetingSummary()) {
      try {
        await meetingApi.deleteSavedMeeting(String(savedDraftIdToDeleteEmail));
        console.log('🗑️ Deleted saved meeting draft before email summary:', savedDraftIdToDeleteEmail);
        setSavedMeetingId(null);
        if (
          continueResumeSavedIdRef.current &&
          String(continueResumeSavedIdRef.current) === String(savedDraftIdToDeleteEmail)
        ) {
          continueResumeSavedIdRef.current = null;
        }
        if (savedMeetingIdRef.current === String(savedDraftIdToDeleteEmail)) {
          savedMeetingIdRef.current = null;
        }
      } catch (error) {
        console.error('❌ Error deleting saved meeting:', error);
        // Don't block the email sending if delete fails
      }
    }

    const routeSavedIdEmail =
      continueResumeSavedIdRef.current ||
      savedMeetingIdRef.current ||
      (effectiveMeetingId ? String(effectiveMeetingId) : undefined);

    const resumePastMeetingIdEmail = continueResumeSummaryIdRef.current;

    // Include notes, savedMeetingId, and summaryPromptId in summary payload for backend
    const emailPayload = {
      ...summaryPayload,
      meetingNotes,
      meetingNotesImages,
      meetingNotesImageTranscripts: resolveMeetingNotesImageTranscriptsForPayload(
        meetingNotesImageTranscripts,
        transcriptionNotes
      ),
      savedMeetingId: routeSavedIdEmail ?? undefined,
      ...(resumePastMeetingIdEmail ? { meetingId: resumePastMeetingIdEmail } : {}),
      ...(isContinueFromExistingMeetingSummary()
        ? { continueFromExistingMeetingSummary: true }
        : {}),
      ...(summaryPromptId && { summaryPromptId }),
    };

    const applyPersistedSummaryEventEmail = (evt: Record<string, unknown>) => {
      const inner = evt.data;
      const base: Record<string, unknown> =
        inner != null && typeof inner === 'object'
          ? { ...(inner as Record<string, unknown>) }
          : { ...evt };
      base.meetingNotesUser = meetingNotes;
      base.meetingNotesTranscription = transcriptionNotes;
      const sum = base.summary as Record<string, unknown> | undefined;
      const rawHist = base.formattedPromptNotesHistory ?? sum?.formattedPromptNotesHistory;
      if (rawHist !== undefined) {
        base.formattedPromptNotesHistory = normalizeFormattedPromptNotesHistory(rawHist);
      }
      return base;
    };

    try {
      const shellEmail = createPastMeetingSummaryShell({
        meetingNotes,
        transcriptionNotes,
        meetingNotesImages,
        meetingNotesImageTranscripts: emailPayload.meetingNotesImageTranscripts as unknown[],
      });

      const runFallbackEmail = async () => {
        const response = await meetingApi.emailPastMeetingSummary(emailPayload, uiLanguage);
        setGeneratedSummary({
          ...response.data,
          meetingNotesUser: meetingNotes,
          meetingNotesTranscription: transcriptionNotes,
        });
        setSuccessMessage(response.message || 'Meeting summary email sent successfully');
        setTimeout(() => setSuccessMessage(''), 5000);
        await clearSession();
        console.log('✅ Meeting summary email sent successfully');
      };

      summaryStreamAbortRef.current?.abort();
      const controllerEmail = new AbortController();
      summaryStreamAbortRef.current = controllerEmail;

      let persistedReceivedEmail = false;

      await meetingApi.streamPastMeetingSummarySend(
        emailPayload,
        uiLanguage,
        {
          onEvent: (evt) => {
            if (controllerEmail.signal.aborted) return;
            const kind = pastSummarySseKind(evt);
            if (kind === 'persisted') {
              persistedReceivedEmail = true;
              setGeneratedSummary(applyPersistedSummaryEventEmail(evt));
              const innerData = evt.data as Record<string, unknown> | undefined;
              const msg =
                typeof evt.message === 'string'
                  ? evt.message
                  : innerData && typeof innerData.message === 'string'
                    ? innerData.message
                    : 'Meeting summary email sent successfully';
              setSuccessMessage(msg);
              setTimeout(() => setSuccessMessage(''), 5000);
              void clearSession();
              setIsGeneratingSummary(false);
              return;
            }
            setGeneratedSummary((prev: Record<string, unknown> | null) =>
              mergePastSummarySseEvent((prev ?? shellEmail) as Record<string, unknown>, evt) as unknown
            );
          },
          onDone: () => {},
          onError: (msg) => {
            console.warn('⚠️ Email summary stream error:', msg);
          },
        },
        controllerEmail.signal
      );

      summaryStreamAbortRef.current = null;

      if (controllerEmail.signal.aborted) {
        return;
      }

      if (!persistedReceivedEmail) {
        console.warn('⚠️ Email summary stream ended without persisted event; falling back to REST');
        await runFallbackEmail();
      }
    } catch (error) {
      console.error('❌ Error emailing meeting summary:', error);
      setSummaryError(error instanceof Error ? error.message : 'Failed to email meeting summary');
    } finally {
      setIsGeneratingSummary(false);
    }
  };

  const handleChooseSummary = (action: 'save' | 'email') => {
    if (action === 'save') {
      setShowMeetingEndModal(false);
      setMeetingPreferredTitleDraft('');
      setShowMeetingPreferredTitleSheet(true);
    } else {
      void handleShareSummaryEmail();
    }
  };

  const promptSaveMeeting = (sendEmail: boolean = false, skipSave: boolean = false) => {
    console.log('📝 Opening save meeting prompt...', { sendEmail, skipSave });
    setMeetingNameInput('');
    setShowSaveMeetingModal(true);
    
    // Store the flags for use in handleSaveMeetingConfirm
    (window as any)._meetingEmailFlag = sendEmail;
    (window as any)._meetingSkipSaveFlag = skipSave;
  };

  const handleSaveMeetingConfirm = async () => {
    console.log('💾 Confirm button pressed, meeting name:', meetingNameInput);
    if (meetingNameInput && meetingNameInput.trim()) {
      setShowSaveMeetingModal(false);
      
      const sendEmail = (window as any)._meetingEmailFlag || false;
      const skipSave = (window as any)._meetingSkipSaveFlag || false;
      
      if (sendEmail) {
        await saveMeetingAndEmail(meetingNameInput.trim(), skipSave);
      } else {
        await saveMeeting(meetingNameInput.trim());
      }
      
      // Clear flags
      delete (window as any)._meetingEmailFlag;
      delete (window as any)._meetingSkipSaveFlag;
    } else {
      setErrorIcon(<CircleAlert size={44} color="#FFFFFF" />);
      setError(t('alerts.enterValidMeetingName'));
    }
  };

  const handleSaveMeetingCancel = async () => {
    console.log('❌ Cancelled save, stopping recording...');
    setShowSaveMeetingModal(false);
    setIsPaused(false);
    setIsListening(false);
    setForcedShowMain(true); // Return to main landing page
    deactivateKeepAwake();
    await audioRecordingService.stopListening();
    console.log('✅ Recording stopped');
  };

  const saveMeeting = async (meetingName: string) => {
    try {
      console.log('💾 Saving meeting:', meetingName);

      const navId = await ensureBackendSavedMeetingId();
      if (navId || isContinueResumeActive()) {
        try {
          await persistLiveMeetingDraft();
          console.log('✅ Final meeting draft persisted');
        } catch (e) {
          console.warn('⚠️ Final persist failed:', e);
        }
      }

      // FIRST: Stop the audio service to prevent callback interference
      console.log('🛑 Stopping audio service first...');
      await audioRecordingService.stopListening();
      
      // Wait a moment for the stop to complete
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // Get context name if available
      const contextName = userContexts.find(c => c.id === selectedContextId)?.name;

      // Create meeting object - save savedSuggestions instead of live suggestions
      const meeting = {
        id: navId ?? `meeting-${Date.now()}`,
        name: meetingName,
        date: new Date().toISOString(),
        context: selectedContextId || '',
        contextName: contextName,
        transcript: finalTranscripts,
        suggestions: savedSuggestions, // Only save the suggestions user saved
        factChecks: factCheckHistory,
        explains: explainHistory,
        meetingNotes,
      };

      console.log('📊 Meeting data:', {
        id: meeting.id,
        name: meeting.name,
        transcripts: meeting.transcript.length,
        suggestions: meeting.suggestions.length,
        factChecks: meeting.factChecks.length,
        explains: meeting.explains.length
      });

      // Load existing meetings
      const savedMeetingsJson = await AsyncStorage.getItem('savedMeetings');
      const savedMeetings = savedMeetingsJson ? JSON.parse(savedMeetingsJson) : [];
      console.log('📦 Existing meetings count:', savedMeetings.length);

      const existingIdx = savedMeetings.findIndex(
        (m: { id?: string }) => m != null && String(m.id) === String(meeting.id)
      );
      if (existingIdx >= 0) savedMeetings[existingIdx] = meeting;
      else savedMeetings.push(meeting);
      console.log('📦 New total meetings:', savedMeetings.length);

      // Save back to storage
      await AsyncStorage.setItem('savedMeetings', JSON.stringify(savedMeetings));
      console.log('✅ Meeting saved to storage');
      
      // Verify it was saved
      const verifyJson = await AsyncStorage.getItem('savedMeetings');
      const verifyMeetings = verifyJson ? JSON.parse(verifyJson) : [];
      console.log('✅ Verified meetings count in storage:', verifyMeetings.length);

      // NOW: Reset all UI states
      console.log('🔄 Resetting UI states...');
      setIsPaused(false);
      setIsListening(false);
      deactivateKeepAwake();
      
      console.log('✅ Meeting saved and UI reset complete');

      // Success - no alert, just log
      console.log(`✅ Meeting "${meetingName}" saved successfully!`);

      await clearSession();
      setForcedShowMain(true);
      if (navId) {
        router.push(`/meeting-details?id=${encodeURIComponent(navId)}&saved=1` as any);
      } else {
        showAppAlert(
          t('alerts.meetingSavedLocalTitle'),
          t('alerts.meetingSavedOfflineBody'),
          [{ text: t('common.ok') }]
        );
      }
    } catch (error) {
      console.error('❌ Error saving meeting:', error);
      setErrorIcon(<CircleAlert size={44} color="#FFFFFF" />);
      setError(t('alerts.saveMeetingFailed'));
      
      // Still reset states even if save failed
      setIsPaused(false);
      setIsListening(false);
      setForcedShowMain(true); // Return to main landing page
      deactivateKeepAwake();
      try {
        await audioRecordingService.stopListening();
      } catch (e) {
        console.log('Audio service already stopped');
      }
    }
  };

  const saveMeetingAndEmail = async (meetingName: string, skipSave: boolean = false) => {
    try {
      console.log('💾📧 Saving meeting and sending email:', meetingName);
      
      let effectiveMeetingId =
        savedMeetingId ??
        continueResumeSavedIdRef.current ??
        savedMeetingIdRef.current ??
        null;
      if (!effectiveMeetingId && finalTranscripts.length > 0 && !isContinueResumeActive()) {
        try {
          const payload = buildSavedMeetingPayload();
          const response = await meetingApi.createSavedMeeting(payload);
          effectiveMeetingId = extractSavedMeetingIdFromResponse(response);
          if (effectiveMeetingId) {
            const sid = String(effectiveMeetingId);
            setSavedMeetingId(sid);
            savedMeetingIdRef.current = sid;
          }
        } catch (e) {
          console.warn('⚠️ On-demand create before save+email failed:', e);
        }
      }
      if (effectiveMeetingId || isContinueResumeActive()) {
        try {
          await persistLiveMeetingDraft();
          console.log('✅ Final meeting draft persisted');
        } catch (e) {
          console.warn('⚠️ Final persist failed:', e);
        }
      }

      // FIRST: Stop the audio service
      console.log('🛑 Stopping audio service first...');
      await audioRecordingService.stopListening();
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // Get context name
      const contextName = userContexts.find(c => c.id === selectedContextId)?.name;

      // Prepare meeting data
      const meetingData = {
        meetingName,
        transcript: finalTranscripts,
        suggestions: savedSuggestions,
        factChecks: factCheckHistory,
        explains: explainHistory,
        context: selectedContextId || '',
        contextName: contextName,
      };

      // Send email (non-blocking)
      console.log('📧 Sending email summary...');
      emailApi.sendMeetingSummary(meetingData);
      console.log('📧 Email will be sent shortly');

      // Save to local storage if not skipping
      if (!skipSave) {
        const meeting = {
          id: String(effectiveMeetingId || `meeting-${Date.now()}`),
          name: meetingName,
          date: new Date().toISOString(),
          context: selectedContextId || '',
          contextName: contextName,
          transcript: finalTranscripts,
          suggestions: savedSuggestions,
          factChecks: factCheckHistory,
          explains: explainHistory,
          meetingNotes,
        };

        const savedMeetingsJson = await AsyncStorage.getItem('savedMeetings');
        const savedMeetings = savedMeetingsJson ? JSON.parse(savedMeetingsJson) : [];
        const mergeIdx = savedMeetings.findIndex(
          (m: { id?: string }) => m != null && String(m.id) === String(meeting.id)
        );
        if (mergeIdx >= 0) savedMeetings[mergeIdx] = meeting;
        else savedMeetings.push(meeting);
        await AsyncStorage.setItem('savedMeetings', JSON.stringify(savedMeetings));
        console.log('✅ Meeting saved to storage');
      }

      // Reset UI states
      console.log('🔄 Resetting UI states...');
      setIsPaused(false);
      setIsListening(false);
      deactivateKeepAwake();
      
      // Show user feedback based on what they chose
      if (skipSave) {
        // Email only
        setSuccessMessage('📧 Email summary will be sent to you shortly');
        setTimeout(() => setSuccessMessage(''), 5000); // Clear after 5 seconds
      } else {
        setTimeout(() => setSuccessMessage(''), 5000);
        const routeId = effectiveMeetingId || savedMeetingIdRef.current || savedMeetingId;
        await clearSession();
        setForcedShowMain(true);
        if (routeId) {
          router.push(`/meeting-details?id=${encodeURIComponent(String(routeId))}&saved=1` as any);
        }
      }
      
      console.log('✅ Meeting processed successfully!');
      
            } catch (error) {
      console.error('❌ Error processing meeting:', error);
      setErrorIcon(<CircleAlert size={44} color="#FFFFFF" />);
      setError(t('alerts.failedToProcessMeetingGeneric'));
      
      // Still reset states
      setIsPaused(false);
      setIsListening(false);
      setForcedShowMain(true); // Return to main landing page
      deactivateKeepAwake();
      try {
        await audioRecordingService.stopListening();
      } catch (e) {
        console.log('Audio service already stopped');
      }
    }
  };
  const onBack = async () => {
    console.log('🔙 Back button pressed');
    if (isListening || isPaused) {
      console.log('📝 Meeting in progress, preserving state');
      
      setForcedShowMain(true);
      setShowMeetingView(false);
      setActiveTab('transcript');
      
      router.push('/');
      return;
    }
    
    console.log('🧹 No active meeting, cleaning up');
    try {
      await audioRecordingService.stopListening();
    } catch {}
  
    setIsPaused(false);
    setIsListening(false);
    setActiveMeeting(null);
    setForcedShowMain(true);
    setShowMeetingView(false);
    setActiveTab('transcript');
    deactivateKeepAwake();
    
    router.replace('/');
  };
  
  // Load a past meeting into current session
  async function loadMeeting(meeting: any) {
    if (!activeMeeting) {
      return;
    }

    try{
    console.log('📂 Loading meeting:', meeting.name);
    console.log('📊 Meeting data to load:', {
      transcripts: meeting.transcript?.length || 0,
      suggestions: meeting.suggestions?.length || 0,
      factChecks: meeting.factChecks?.length || 0,
      explains: meeting.explains?.length || 0,
      context: meeting.contextName || meeting.context,
      isSavedMeeting: meeting.isSavedMeeting
    });
    
    // If this is a saved meeting, restore the savedMeetingId for auto-save
    await clearSession();

    applyContinueResumeContextFromMeetingData({
      id: meeting.id,
      resumeMeta: meeting.resumeMeta,
      preferredMeetingTitleForResume: meeting.preferredMeetingTitleForResume,
    });

    const backendDraftId =
      continueResumeSavedIdRef.current ||
      (meeting.isSavedMeeting && meeting.id ? String(meeting.id) : null);
    if (backendDraftId) {
      setSavedMeetingId(backendDraftId);
      savedMeetingIdRef.current = backendDraftId;
      console.log('💾 Restored backend draft id for auto-save:', backendDraftId);
    }
    
    // Restore meeting notes and images (clearSession clears them)
    const rawNotes = meeting.meetingNotes ?? meeting.summary?.meetingNotes ?? '';
    const images = meeting.meetingNotesImages ?? meeting.summary?.meetingNotesImages ?? [];
    const mts =
      meeting.meetingNotesImageTranscripts ?? meeting.summary?.meetingNotesImageTranscripts ?? [];
    setMeetingNotesImageTranscripts(Array.isArray(mts) ? [...mts] : []);
    setMeetingNotes(getUserNotesForDisplay(rawNotes, images, mts));
    setTranscriptionNotes(getTranscriptionForDisplay(rawNotes, images, mts));
    if (images?.length) setMeetingNotesImages(Array.isArray(images) ? images : []);
    if (rawNotes || (images?.length) || (Array.isArray(mts) && mts.length > 0)) {
      console.log(
        '✅ Loaded meeting notes:',
        rawNotes?.length || 0,
        'chars, images:',
        images?.length || 0,
        'imageTranscripts:',
        Array.isArray(mts) ? mts.length : 0
      );
    }
    
    // Stop any current recording first
    if (isListening) {
      audioRecordingService.stopListening();
      setIsListening(false);
      setIsPaused(false);
      deactivateKeepAwake();
    }
    
    // Load transcript data
    const meetingTranscript: TranscriptItem[] = meeting.transcript || [];
    setFinalTranscripts(meetingTranscript);
    setTranscripts(meetingTranscript);
    setFullTranscript(
      meetingTranscript.map((item: TranscriptItem) => {
        const speakerName = speakerDisplayLabel(t, item.speaker, (item as { speakerLabel?: string }).speakerLabel);
        return {
          text: item.text,
          speaker: speakerName,
        };
      })
    );
    setCurrentTranscriptIndex(meetingTranscript.length - 1 || -1);
    console.log('✅ Loaded transcript:', meetingTranscript.length || 0, 'items');
    
    // Load fact check history directly to state
    if (meeting.factChecks && meeting.factChecks.length > 0) {
      setFactCheckHistory(meeting.factChecks);
      // Auto-switch to history sub-tab
      setFactCheckSubTab('history');
      console.log('✅ Loaded fact checks:', meeting.factChecks.length, 'items');
      console.log('📍 Switched Fact Check tab to History view');
    } else {
      setFactCheckHistory([]);
      console.log('📭 No fact checks to load');
    }
    
    // Load explain history directly to state
    if (meeting.explains && meeting.explains.length > 0) {
      setExplainHistory(meeting.explains);
      // Auto-switch to history sub-tab
      setExplainSubTab('history');
      console.log('✅ Loaded explains:', meeting.explains.length, 'items');
      console.log('📍 Switched Explain tab to History view');
    } else {
      setExplainHistory([]);
      console.log('📭 No explains to load');
    }
    
    // Load context
    if (meeting.context) {
      setSelectedContextId(meeting.context);
      console.log('✅ Loaded context:', meeting.contextName || meeting.context);
    }
    
    // Load suggestions into savedSuggestions (so they appear in the history section)
    if (meeting.suggestions && meeting.suggestions.length > 0) {
      setSavedSuggestions(meeting.suggestions);
      setSuggestionsSubTab('history'); // Switch to history sub-tab
      
      // Check if there's a requested tab
      const requestedTab = await AsyncStorage.getItem('requestTab');
      if (requestedTab) {
        setActiveTab(requestedTab as TabKey);
        console.log('✅ Loaded suggestions into saved:', meeting.suggestions.length, 'items');
        console.log('📍 Using requested tab:', requestedTab);
        await AsyncStorage.removeItem('requestTab');
      } else {
        setActiveTab('suggestions');
      console.log('✅ Loaded suggestions into saved:', meeting.suggestions.length, 'items');
      console.log('📍 Switched to Suggestions tab -> History view');
      }
    } else {
      setSavedSuggestions([]);
      
      // Check if there's a requested tab
      const requestedTab = await AsyncStorage.getItem('requestTab');
      if (requestedTab) {
        setActiveTab(requestedTab as TabKey);
        console.log('📍 Using requested tab:', requestedTab);
        await AsyncStorage.removeItem('requestTab');
      } else {
      // Switch to transcript tab to show loaded data
      setActiveTab('transcript');
      console.log('📍 Switched to Transcript tab');
      }
    }
    
    // Clear loaded suggestions as we're now in a continued meeting
    setLoadedSuggestions([]);
    
    // Assign an active session ID for this resumed meeting so transcripts and suggestions are accepted (same as a new meeting)
    const resumedSessionId = `session-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    currentSessionIdRef.current = resumedSessionId;
    console.log('🆔 [RESUMED SESSION ID] Active session for continued meeting:', resumedSessionId);
    
    // Switch to meeting view (hide the welcome/main screen)
    setForcedShowMain(false);
    setShowMeetingView(true); // Hide tab bar immediately
  } catch (error) {
    console.error('❌ Error loading meeting:', error);
    setErrorIcon(<CircleAlert size={44} color="#FFFFFF" />);
    setError(t('alerts.failedToLoadMeetingGeneric'));
  } finally {
    setIsLoadingMeetingFromHistory(false);
  }
    
    // Start listening (continue the meeting) — UI only after native start succeeds
    try {
      console.log('🎤 Starting to listen for continued meeting...');
      await audioRecordingService.startListening();
      setIsListening(true);
      setIsPaused(false);
      activateKeepAwake();
      console.log('✅ Listening started for continued meeting');
    } catch (error) {
      console.error('❌ Failed to start listening:', error);
      setIsListening(false);
      setIsPaused(false);
      deactivateKeepAwake();
      setErrorIcon(<AudioLinesIcon size={44} color="#FFFFFF" />);
      setError(t('alerts.failedToStartListeningGeneric'));
    }
    
    console.log('✅ Meeting loaded successfully!');
    console.log('📋 To view:');
    console.log('  - Transcript: See loaded conversation');
    console.log('  - Fact Checks: Switch to "History" sub-tab');
    console.log('  - Explains: Switch to "History" sub-tab');
  }

  const handlePauseListening = async () => {
    try {
      console.log('🔴 handlePauseListening called');
      if (isPaused) {
        // Resuming
        console.log('🔴 handlePauseListening: is paused, starting listening and setting is paused to false');
        await audioRecordingService.startListening();
        setIsPaused(false);
      } else {
        // Pausing - set paused state and ensure isListening stays true
        setIsPaused(true);
        setIsListening(true); // Keep listening state true to show pause controls
        await audioRecordingService.stopListening();
      }
    } catch (error) {
      console.error('Error pausing/resuming listening:', error);
      setErrorIcon(<AudioLinesIcon size={44} color="#FFFFFF" />);
      setError(t('alerts.failedToPauseResumeListening'));
    }
  };


  // Use focus effect to check for toggle pause flag
  useFocusEffect(
    useCallback(() => {
      const checkAndHandleFlag = async () => {
        try {
          const shouldTogglePause = await AsyncStorage.getItem('togglePauseFromRecordButton');
          if (shouldTogglePause === 'true') {
            console.log('🎯 Toggle pause flag detected (immediate check)');
            await AsyncStorage.removeItem('togglePauseFromRecordButton');
            // Switch straight to meeting view
            setForcedShowMain(false);
            setShowMeetingView(true);
            
            const currentIsListening = isListeningRef.current;
            const currentIsPaused = isPausedRef.current;
            
            console.log('🎯 State:', { currentIsListening, currentIsPaused });
            
            if (currentIsListening || currentIsPaused) {
              console.log('🎯 Calling handlePauseListening ');
              setIsTransitioning(true);
              try {
                await handlePauseListening();
              } finally {
                setIsTransitioning(false);
              }
            }
          }
        } catch (error) {
          console.error('Error checking flag:', error);
        }
      };
      checkAndHandleFlag();
      
      const interval = setInterval(checkAndHandleFlag, 100);
      
      return () => clearInterval(interval);
    }, [handlePauseListening, setIsTransitioning])
  );

  // Center tab: while actively listening, open full meeting view (same as "Back to Meeting")
  useFocusEffect(
    useCallback(() => {
      const checkOpenMeetingFlag = async () => {
        try {
          const shouldOpen = await AsyncStorage.getItem('openActiveMeetingFromRecordButton');
          if (shouldOpen === 'true') {
            await AsyncStorage.removeItem('openActiveMeetingFromRecordButton');
            setForcedShowMain(false);
            setShowMeetingView(true);
            setActiveTab('transcript');
          }
        } catch (error) {
          console.error('Error checking open meeting from record button:', error);
        }
      };
      checkOpenMeetingFlag();
      const interval = setInterval(checkOpenMeetingFlag, 100);
      return () => clearInterval(interval);
    }, [setShowMeetingView])
  );

  // Auto-request cards when queue is low and conditions are met
  useEffect(() => {
    const shouldRequestCard = () => {
      const hasEnoughTranscript = fullTranscript.length > 0;
      const bothSpeakersSpoken = speakersSpoken.has(0) && (speakersSpoken.has(1) || speakersSpoken.size > 1);
      const queueNeedsCards = queueCards.length < 2;
      const notCurrentlyRequesting = pendingRequestsRef.current === 0;
      
      return hasEnoughTranscript && bothSpeakersSpoken && queueNeedsCards && notCurrentlyRequesting;
    };

    if (shouldRequestCard()) {
      console.log('Auto-requesting card due to state change');
      const timeoutId = setTimeout(() => requestQueueSuggestion(), 500);
      return () => clearTimeout(timeoutId);
    }
  }, [queueCards.length, speakersSpoken, fullTranscript.length]);

  // Helper function to maintain 2 cards in queue
  const requestQueueSuggestion = async (transcriptToUse?: FullTranscriptItem[]) => {
    const transcript = transcriptToUse || fullTranscript;
    
    // Check current queue state using ref (more reliable than state)
    const currentQueueLength = queueCardsRef.current.length;
    const currentPendingRequests = pendingRequestsRef.current;
    
    // Don't request if conditions not met
    if (transcript.length === 0 || 
        currentQueueLength >= 2 || 
        currentPendingRequests >= 2 ||
        currentQueueLength + currentPendingRequests >= 2) {
      console.log("Blocking request - conditions not met", {
        transcriptLength: transcript.length,
        currentQueueLength,
        currentPendingRequests,
        total: currentQueueLength + currentPendingRequests
      });
      return;
    }
    
    console.log("Requesting suggestion to fill queue", { 
      currentQueueLength, 
      pendingRequests: currentPendingRequests 
    });
    
    // Increment pending requests counter
    pendingRequestsRef.current += 1;
    setIsRequestingCard(true);
    
    try {
      const transcription = transcript
        .map((item) => {
          let label: string = item.speaker;
          if (item.speaker === 'me') label = t('meeting.speakerYou');
          else if (item.speaker === 'other person') label = t('meeting.speakerOtherPerson');
          return `${label}: ${item.text}`;
        })
        .join('\n');
      const suggestion = await generateQueueSuggestion(transcription, usedTitles);
      
      console.log(suggestion, "suggestion received");
      
      if (suggestion) {
        setQueueCards(prev => [...prev, suggestion]);
        setUsedTitles(prev => [...prev, suggestion.title]);
      }
    } catch (error) {
      console.error('Error generating suggestion:', error);
    } finally {
      // Always decrement pending requests counter
      pendingRequestsRef.current = Math.max(0, pendingRequestsRef.current - 1);
      setIsRequestingCard(pendingRequestsRef.current > 0);
    }
  };
  


  useEffect(() => {
    // Permissions are handled internally by the platform-specific audio service
    connectWebSocket();

    return () => {
      if (afkCommandTimeoutRef.current) {
        clearTimeout(afkCommandTimeoutRef.current);
        afkCommandTimeoutRef.current = null;
      }
      if (wsReconnectTimerRef.current) {
        clearTimeout(wsReconnectTimerRef.current);
        wsReconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
      if (!isPausedRef.current) {
        stopListening();
      }
      deactivateKeepAwake();
    };
  }, []);

  // Load history from AsyncStorage on mount
  useEffect(() => {
    const loadHistory = async () => {
      try {
        const factCheckHistoryData = await AsyncStorage.getItem('factCheckHistory');
        const explainHistoryData = await AsyncStorage.getItem('explainHistory');
        
        if (factCheckHistoryData) {
          setFactCheckHistory(JSON.parse(factCheckHistoryData));
        }
        if (explainHistoryData) {
          setExplainHistory(JSON.parse(explainHistoryData));
        }
      } catch (error) {
        console.error('Error loading history:', error);
      }
    };
    
    loadHistory();
  }, []);

  // Check premium access when user is authenticated (poll aligns with trial/subscription changes)
  useEffect(() => {
    const checkPremium = async () => {
      // Only check if user is authenticated
      if (!user) {
        setHasPremiumAccess(false);
        previousPremiumAccessRef.current = false;
        setPremiumBillingUi({});
        return;
      }

      try {
        setIsPremiumChecking(true);
        const res = await subscriptionApi.checkPremiumAccess();
        const hasAccess = !!res?.hasAccess;
        const previousAccess = previousPremiumAccessRef.current;
        
        setHasPremiumAccess(hasAccess);
        previousPremiumAccessRef.current = hasAccess;
        setPremiumBillingUi({
          canStartFreeTrial: res.canStartFreeTrial,
          canSubscribeCheckout: res.canSubscribeCheckout,
        });

        if (previousAccess && !hasAccess) {
          setActiveTab((t) => (t === 'factCheck' || t === 'explain' ? 'transcript' : t));
        }

        // Show success message if premium was just activated
        if (hasAccess && !previousAccess) {
          
        }
      } catch (e) {
        console.error('Premium access check failed:', e);
        setHasPremiumAccess(false);
        previousPremiumAccessRef.current = false;
        setPremiumBillingUi({});
      } finally {
        setIsPremiumChecking(false);
      }
    };
    
    // Check immediately on mount or when user changes
    checkPremium();
    
    // Poll subscription / trial access (webhooks update server; client refreshes periodically)
    const interval = setInterval(checkPremium, 15000);
    
    // Cleanup interval on unmount
    return () => clearInterval(interval);
  }, [user]);

  // Handler to open subscription portal (reused from account screen)
  const handleOpenSubscriptionPortal = async (
    interval: SubscriptionBillingInterval = 'month'
  ) => {
    try {
      setIsGeneratingSubLink(true);
      await WebBrowser.warmUpAsync();
      const authUrl = await getSubscriptionAuthLink(interval);
      console.log('Opening subscription URL:', authUrl);

      // Standard in-app browser; page handles its own redirects and localStorage
      const result = await WebBrowser.openBrowserAsync(authUrl);
      console.log('WebBrowser result:', result);

      // If the in-app browser was cancelled or failed, offer a fallback
      if (result.type !== 'opened') {
        showAppAlert(
          t('subscription.openInBrowser'),
          t('alerts.openBrowserFallbackBody'),
          [
            { text: t('alerts.openLink'), onPress: async () => { try { await Linking.openURL(authUrl); } catch (_) {} } },
            { text: t('common.cancel'), style: 'cancel' }
          ]
        );
      }
    } catch (error) {
      console.error('Error opening subscription management:', error);
      showAppAlert(t('common.error'), t('alerts.subscriptionPortalError'));
    } finally {
      setIsGeneratingSubLink(false);
      try { await WebBrowser.coolDownAsync(); } catch (_) {}
      setShowPremiumModal(false); // Close modal after opening portal
    }
  };

  const handleStartFreeTrialFromModal = useCallback(async () => {
    try {
      setIsStartingTrial(true);
      await subscriptionApi.startFreeTrial();
      await refreshAuth();
      const res = await subscriptionApi.checkPremiumAccess();
      const access = !!res?.hasAccess;
      setHasPremiumAccess(access);
      setPremiumBillingUi({
        canStartFreeTrial: res.canStartFreeTrial,
        canSubscribeCheckout: res.canSubscribeCheckout,
      });
      if (access) {
        setShowPremiumModal(false);
        showAppAlert(t('premium.freeTrialActive'), t('premium.premiumFeaturesUnlocked'));
      } else {
        showAppAlert(
          t('alerts.trialProcessing'),
          t('alerts.trialProcessingBody')
        );
      }
    } catch (error) {
      console.error('Start free trial:', error);
      showAppAlert(
        t('alerts.couldNotStartTrial'),
        error instanceof Error ? error.message : t('alerts.trialStartGenericError')
      );
    } finally {
      setIsStartingTrial(false);
    }
  }, [refreshAuth, t]);

  // Get screen width for tab scrolling
  const screenWidth = Dimensions.get('window').width;

  // Post-meeting summary: only transcript + suggestions without premium; rest opens upgrade
  const handleSummaryTabChange = useCallback(
    (tab: 'summary' | 'transcript' | 'afk' | 'suggestions' | 'factChecks' | 'explain') => {
      const locked =
        !hasPremiumAccess &&
        (tab === 'summary' || tab === 'factChecks' || tab === 'explain');
      if (locked) {
        setShowPremiumModal(true);
        return;
      }
      setSummaryActiveTab(tab);
    },
    [hasPremiumAccess]
  );

  const handleAfkToggle = useCallback(() => {
    if (!isListening && !isPaused) return;
    if (isAfkActionPending) return;
    if (!audioRecordingService.getConnectionStatus()) {
      showAppAlert(
        t('meeting.afkAlertNotConnectedTitle'),
        t('meeting.afkAlertNotConnectedBody'),
        [{ text: t('common.ok') }]
      );
      return;
    }
    if (afkCommandTimeoutRef.current) {
      clearTimeout(afkCommandTimeoutRef.current);
      afkCommandTimeoutRef.current = null;
    }
    setIsAfkActionPending(true);
    const payload = isAfkMode
      ? ({ type: 'afk_end' } as const)
      : ({ type: 'afk_start', startedAt: new Date().toISOString() } as const);
    const sent = audioRecordingService.sendSessionJson({ ...payload });
    if (!sent) {
      setIsAfkActionPending(false);
      showAppAlert(
        t('meeting.afkAlertTitle'),
        t('meeting.afkAlertSendFailedBody'),
        [{ text: t('common.ok') }]
      );
      return;
    }
    afkCommandTimeoutRef.current = setTimeout(() => {
      afkCommandTimeoutRef.current = null;
      setIsAfkActionPending(false);
      setIsAfkSummaryGenerating(false);
      showAppAlert(
        t('meeting.afkAlertTitle'),
        t('meeting.afkAlertTimeoutBody'),
        [{ text: t('common.ok') }]
      );
    }, 45000);
  }, [isListening, isPaused, isAfkActionPending, isAfkMode, t]);

  useEffect(() => {
    if (!showSummaryModal || hasPremiumAccess) return;
    setSummaryActiveTab((tab) =>
      tab === 'summary' || tab === 'factChecks' || tab === 'explain' ? 'transcript' : tab
    );
  }, [showSummaryModal, hasPremiumAccess]);

  useEffect(() => {
    if (showPremiumModal) {
      setPromoCodeInput('');
    }
  }, [showPremiumModal]);

  const handleApplyPromoFromModal = useCallback(async () => {
    const code = promoCodeInput.trim();
    if (!code) {
      showAppAlert(t('premium.promoCode'), t('alerts.enterPromoCodeMessage'));
      return;
    }
    try {
      setPromoSubmitting(true);
      await subscriptionApi.redeemLifetimePromo(code);
      await refreshAuth();
      const res = await subscriptionApi.checkPremiumAccess();
      setHasPremiumAccess(!!res?.hasAccess);
      setPremiumBillingUi({
        canStartFreeTrial: res.canStartFreeTrial,
        canSubscribeCheckout: res.canSubscribeCheckout,
      });
      setShowPremiumModal(false);
      setPromoCodeInput('');
      showAppAlert(t('common.success'), t('alerts.accountFullAccess'));
    } catch (e) {
      showAppAlert(t('premium.promoCode'), e instanceof Error ? e.message : t('alerts.promoApplyFailed'));
    } finally {
      setPromoSubmitting(false);
    }
  }, [promoCodeInput, refreshAuth, t]);

  // Intercept tab changes for premium features (Fact Check & Explain only; suggestions stay free)
  const handleTabChange = useCallback((tab: TabKey) => {
    if ((tab === 'factCheck' || tab === 'explain') && !hasPremiumAccess) {
      setShowPremiumModal(true);
      return;
    }
    setForcedShowMain(false);
    setShowMeetingView(true); // Hide tab bar immediately
    // Just set the active tab - the useEffect will handle scrolling
    setActiveTab(tab);
  }, [hasPremiumAccess, setShowPremiumModal]);

  // Handle scroll events from the horizontal tab ScrollView (only for user-initiated scrolls)
  const handleTabScroll = useCallback((event: any) => {
    // Ignore scroll events during programmatic scrolling
    if (isProgrammaticScrollRef.current) {
      return;
    }
    
    const offsetX = event.nativeEvent.contentOffset.x;
    // Use more precise calculation to ensure we get the correct tab index
    const tabIndex = Math.round(offsetX / screenWidth);
    
    // Validate that we're close to a snap position (within 10% of screen width)
    // This prevents incorrect tab selection when scroll is in between tabs
    const expectedOffset = tabIndex * screenWidth;
    const offsetDifference = Math.abs(offsetX - expectedOffset);
    const threshold = screenWidth * 0.1; // 10% threshold
    
    if (offsetDifference > threshold) {
      // Scroll position is not at a valid snap position, ignore this event
      return;
    }
    
    if (tabIndex >= 0 && tabIndex < TAB_KEYS.length) {
      const newTab = TAB_KEYS[tabIndex];
      if (newTab !== activeTab) {
        // Check for premium access before setting tab
        if ((newTab === 'factCheck' || newTab === 'explain') && !hasPremiumAccess) {
          // Scroll back to the previous tab
          isProgrammaticScrollRef.current = true;
          const currentIndex = TAB_KEYS.indexOf(activeTab);
          tabScrollViewRef.current?.scrollTo({
            x: currentIndex * screenWidth,
            animated: true,
          });
          setTimeout(() => {
            isProgrammaticScrollRef.current = false;
          }, 500);
          setShowPremiumModal(true);
        } else {
          setActiveTab(newTab);
        }
      }
    }
  }, [activeTab, hasPremiumAccess, screenWidth]);
  
  // Separate handler for scroll end drag (fires before momentum scroll ends)
  // Only update if we're already at a valid snap position
  const handleScrollEndDrag = useCallback((event: any) => {
    // Ignore scroll events during programmatic scrolling
    if (isProgrammaticScrollRef.current) {
      return;
    }
    
    const offsetX = event.nativeEvent.contentOffset.x;
    const tabIndex = Math.round(offsetX / screenWidth);
    
    // Only update on drag end if we're very close to a snap position (within 5%)
    // Otherwise, let onMomentumScrollEnd handle it after paging completes
    const expectedOffset = tabIndex * screenWidth;
    const offsetDifference = Math.abs(offsetX - expectedOffset);
    const threshold = screenWidth * 0.05; // 5% threshold for drag end
    
    if (offsetDifference <= threshold && tabIndex >= 0 && tabIndex < TAB_KEYS.length) {
      const newTab = TAB_KEYS[tabIndex];
      if (newTab !== activeTab) {
        // Check for premium access before setting tab
        if ((newTab === 'factCheck' || newTab === 'explain') && !hasPremiumAccess) {
          // Scroll back to the previous tab
          isProgrammaticScrollRef.current = true;
          const currentIndex = TAB_KEYS.indexOf(activeTab);
          tabScrollViewRef.current?.scrollTo({
            x: currentIndex * screenWidth,
            animated: true,
          });
          setTimeout(() => {
            isProgrammaticScrollRef.current = false;
          }, 500);
          setShowPremiumModal(true);
        } else {
          setActiveTab(newTab);
        }
      }
    }
  }, [activeTab, hasPremiumAccess, screenWidth]);

  // Sync scroll position when activeTab changes programmatically (e.g., from button clicks)
  useEffect(() => {
    const tabIndex = TAB_KEYS.indexOf(activeTab);
    if (tabIndex >= 0 && tabScrollViewRef.current) {
      // Set flag to ignore scroll events during programmatic scroll
      isProgrammaticScrollRef.current = true;
      
      // Small delay to ensure ScrollView is mounted
      setTimeout(() => {
        tabScrollViewRef.current?.scrollTo({
          x: tabIndex * screenWidth,
          animated: true,
        });
        
        // Reset flag after animation completes (typically 300ms, but give it extra time)
        setTimeout(() => {
          isProgrammaticScrollRef.current = false;
        }, 500);
      }, 100);
    }

    // Scroll tab navigation to show the active tab button
    if (tabNavigationScrollViewRef.current) {
      setTimeout(() => {
        if (activeTab === 'explain') {
          // Scroll all the way to the right for explain tab
          tabNavigationScrollViewRef.current?.scrollToEnd({ animated: true });
        } else {
          // For other tabs, scroll to show them (scroll to position based on tab index)
          // Calculate approximate scroll position based on tab index
          // Each tab button is roughly 120px wide (94px minWidth + padding)
          const scrollX = tabIndex * 120;
          tabNavigationScrollViewRef.current?.scrollTo({
            x: scrollX,
            animated: true,
          });
        }
      }, 150);
    }
  }, [activeTab, screenWidth]);

  // Set initial scroll position on mount
  useEffect(() => {
    const tabIndex = TAB_KEYS.indexOf(activeTab);
    if (tabIndex >= 0 && tabScrollViewRef.current) {
      // Delay to ensure ScrollView is mounted
      setTimeout(() => {
        tabScrollViewRef.current?.scrollTo({
          x: tabIndex * screenWidth,
          animated: false,
        });
      }, 200);
    }
  }, []); // Only run on mount

  // Intercept premium feature button clicks
  const handleFactCheckClick = () => {
    if (!hasPremiumAccess) {
      setShowPremiumModal(true);
      return;
    }
    performFactCheck();
  };

  const handleExplainClick = () => {
    if (!hasPremiumAccess) {
      setShowPremiumModal(true);
      return;
    }
    performExplain();
  };

  // Auto-scroll to bottom when new content is added
  useEffect(() => {
    if (scrollViewRef.current && transcripts.length > 0) {
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [transcripts.length]);

  // Auto-scroll transcript view when new final transcripts are added
  useEffect(() => {
    if (transcriptScrollViewRef.current && finalTranscripts.length > 0) {
      setTimeout(() => {
        transcriptScrollViewRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [finalTranscripts.length]);

  // Debug state changes
  useEffect(() => {
    
  }, [transcripts]);



  const connectWebSocket = () => {
    if (wsReconnectTimerRef.current) {
      clearTimeout(wsReconnectTimerRef.current);
      wsReconnectTimerRef.current = null;
    }

    if (wsRef.current) {
      wsRef.current.close();
    }

    wsRef.current = new WebSocket(WS_BASE_URL);

    wsRef.current.onopen = () => {
      setIsConnected(true);
      wsReconnectAttemptsRef.current = 0;
    };
    
    wsRef.current.onmessage = (event) => {
      try {
        const data: WebSocketMessage = JSON.parse(event.data);
        
        switch (data.type) {
          case 'session_opened':
            // Don't clear transcripts on session open to preserve stored data
            console.log('🎯 WebSocket session opened - preserving stored transcripts');
            break;
            

            
          case 'final_transcript':
            // Ignore transcript messages if we're not actively listening
            if (!isListeningRef.current) {
              console.log('⚠️ Ignoring final_transcript - not listening:', data.text);
              break;
            }
            
            if (data.text && data.speaker !== undefined && data.timestamp) {
              const newText = data.text.trim();
              const newSpeaker = data.speaker;

              if (data.afkActive) {
                afkRuntimeRef.current.appendAfkEntry({
                  timestamp: String(data.timestamp),
                  speaker: newSpeaker,
                  text: newText,
                });
              }

              let updatedTranscript: FullTranscriptItem[] = [];
              setFullTranscript(prev => {
                updatedTranscript = [
                  ...prev,
                  { text: newText, speaker: data.speaker === 0 ? "me" : "other person" }
                ];
                return updatedTranscript;
              });
              
              // Track which speakers have spoken
              setSpeakersSpoken(prev => {
                const updated = new Set(prev);
                updated.add(newSpeaker);
                
                // Speaker tracking for card generation (handled by useEffect now)
                
                return updated;
              });
              
              // Check if this is a duplicate of the last final transcript
              console.log(data.speaker, "speaker")
              console.log('🎯 Checking duplicate - newText:', newText, 'lastFinalTranscript.current:', lastFinalTranscript.current);
              if (newText !== lastFinalTranscript.current) {
                
                // Add to final transcripts (new persistent storage)
                const newTranscriptItem: TranscriptItem = {
                  speaker: newSpeaker,
                  text: newText,
                  confidence: data.confidence || 0.9,
                  timestamp: data.timestamp!
                };
                
                setFinalTranscripts(prev => {
                  // Check if the previous entry has only one word
                  if (prev.length > 0) {
                    const lastItem = prev[prev.length - 1];
                    if (hasOnlyOneWord(lastItem.text)) {
                      // Merge new text with previous entry
                      const mergedText = `${lastItem.text} ${newText}`.trim();
                      const mergedItem: TranscriptItem = {
                        ...lastItem,
                        text: mergedText,
                        timestamp: data.timestamp! // Update timestamp to latest
                      };
                      const updated = [...prev.slice(0, -1), mergedItem];
                      console.log('🎯 Merged transcript with previous single-word entry:', mergedItem);
                      console.log('🎯 Final transcripts updated:', updated.length, 'items');
                      return updated;
                    }
                  }
                  
                  // Otherwise, add as new entry
                  const updated = [...prev, newTranscriptItem];
                  console.log('🎯 Final transcripts updated:', updated.length, 'items');
                  console.log('🎯 Latest transcript:', newTranscriptItem);
                  return updated;
                });

                // Also update legacy transcripts list with same logic
                setTranscripts(prev => {
                  if (prev.length > 0) {
                    const lastItem = prev[prev.length - 1];
                    if (hasOnlyOneWord(lastItem.text)) {
                      // Merge new text with previous entry
                      const mergedText = `${lastItem.text} ${newText}`.trim();
                      const mergedItem: TranscriptItem = {
                        ...lastItem,
                        text: mergedText,
                        timestamp: data.timestamp!
                      };
                      return [...prev.slice(0, -1), mergedItem];
                    }
                  }
                  return [...prev, newTranscriptItem];
                });

                // Remember this final transcript to avoid duplicates
                lastFinalTranscript.current = newText;
              } else {
              }
            }
            break;

          case 'error':
            if (data.error) {
              setErrorIcon(<CircleAlert size={44} color="#FFFFFF" />);
              setError(data.error);
            }
            break;
            
          case 'session_closed':
          case 'stopped':
            // Session ended
            break;
        }
      } catch (error) {
        // Silently handle parsing errors
      }
    };
    
    wsRef.current.onclose = () => {
      setIsConnected(false);
      scheduleWsReconnect();
    };
    
    wsRef.current.onerror = (error) => {
      console.warn('⚠️ Home-tab WebSocket error, will reconnect automatically');
    };
  };

  const scheduleWsReconnect = () => {
    if (wsReconnectTimerRef.current) return;
    const attempt = wsReconnectAttemptsRef.current;
    const delay = Math.min(2000 * Math.pow(2, attempt), 30000);
    wsReconnectAttemptsRef.current = attempt + 1;
    console.log(`🔄 Scheduling home-tab WS reconnect in ${delay}ms (attempt ${attempt + 1})`);
    wsReconnectTimerRef.current = setTimeout(() => {
      wsReconnectTimerRef.current = null;
      connectWebSocket();
    }, delay);
  };

  const stopListening = async () => {
    console.log('🛑 stopListening called');
    currentSessionIdRef.current = null; // Block further transcripts/suggestions from applying to a new session

    if (isAfkModeRef.current) {
      try {
        audioRecordingService.sendSessionJson({ type: 'afk_end' });
      } catch {
        /* ignore */
      }
      if (afkCommandTimeoutRef.current) {
        clearTimeout(afkCommandTimeoutRef.current);
        afkCommandTimeoutRef.current = null;
      }
      const endedAt = new Date().toISOString();
      setAfkSessions((prev) => {
        if (prev.length === 0) return prev;
        const last = prev[prev.length - 1];
        if (last.endedAt != null) return prev;
        const startedAt = last.startedAt;
        const count = afkTranscriptEntriesRef.current.filter((e) => {
          const t = new Date(e.timestamp).getTime();
          return (
            t >= new Date(startedAt).getTime() &&
            t <= new Date(endedAt).getTime()
          );
        }).length;
        const copy = [...prev];
        copy[copy.length - 1] = { ...last, endedAt: endedAt, entryCount: count };
        return copy;
      });
      setIsAfkMode(false);
      setIsAfkActionPending(false);
    }
    
    // Stop the audio recording service first
    try {
      await audioRecordingService.stopListening();
      console.log('✅ audioRecordingService stopped');
    } catch (error) {
      console.error('Error stopping audioRecordingService:', error);
    }
    
    if (recordingIntervalRef.current) {
      clearInterval(recordingIntervalRef.current);
      recordingIntervalRef.current = null;
    }
    
    if (recordingRef.current) {
      try {
        await recordingRef.current.stopAndUnloadAsync();
        recordingRef.current = null;
      } catch (error) {
        console.error('Error stopping recording:', error);
      }
    }
    
    setIsListening(false);
    setIsPaused(false);
    
    // Allow screen timeout again
    deactivateKeepAwake();
    
    // Send stop message to server
    try {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({
          type: 'stop'
        }));
      }
    } catch (error) {
      console.log('⚠️ WebSocket already closed, skipping stop message');
    }
  };

  const clearAll = () => {
    setTranscripts([]);
    setFinalTranscripts([]);
    setFullTranscript([]);
    setQueueCards([]);
    setSpeakersSpoken(new Set());
    setUsedTitles([]);
    pendingRequestsRef.current = 0;
    setIsRequestingCard(false);
    lastFinalTranscript.current = '';
    setTranscript('');
  };

  // Save fact check to history
  const saveFactCheckToHistory = async (data: any) => {
    const historyItem = {
      id: `factcheck-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(localeTag, { hour: '2-digit', minute: '2-digit' }),
      data: data
    };
    const newHistory = [historyItem, ...factCheckHistory];
    setFactCheckHistory(newHistory);
    
    // Save to AsyncStorage
    try {
      await AsyncStorage.setItem('factCheckHistory', JSON.stringify(newHistory));
    } catch (error) {
      console.error('Error saving fact check history:', error);
    } finally {
      clearFactCheck();
    }
  };

  // Save explanation to history
  const saveExplainToHistory = async (data: any) => {
    const historyItem = {
      id: `explain-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(localeTag, { hour: '2-digit', minute: '2-digit' }),
      data: data
    };
    const newHistory = [historyItem, ...explainHistory];
    setExplainHistory(newHistory);
    
    // Save to AsyncStorage
    try {
      await AsyncStorage.setItem('explainHistory', JSON.stringify(newHistory));
    } catch (error) {
      console.error('Error saving explain history:', error);
    } finally {
      clearExplain();
    }
  };

  const clearSession = async () => {
    try {
      const stoppedSessionId = currentSessionIdRef.current;
      currentSessionIdRef.current = null;
      console.log('🆔 Session stopped:', stoppedSessionId);
      console.log('🧹 Clearing session...');
      setTranscript('');
      setIsAfkMode(false);
      setIsAfkActionPending(false);
      setIsAfkSummaryGenerating(false);
      setAfkSessions([]);
      setAfkTranscriptEntries([]);
      setLatestAfkSummary(null);
      afkDedupeKeysRef.current.clear();
      setShowAfkCatchupModal(false);
      setAfkCatchupModalData(null);
      if (afkCommandTimeoutRef.current) {
        clearTimeout(afkCommandTimeoutRef.current);
        afkCommandTimeoutRef.current = null;
      }
      pendingRequestsRef.current = 0;
      lastFinalTranscript.current = '';
      // Clear all transcript and suggestion data
      setTranscripts([]);
      setFinalTranscripts([]);
      setFullTranscript([]);
      setQueueCards([]);
      setSpeakersSpoken(new Set());
      setIsRequestingCard(false);
      setUsedTitles([]);
      setCurrentTranscriptIndex(-1);
      
      // Clear loaded suggestions
      setLoadedSuggestions([]);
      setSavedSuggestions([]);
      setHasGeneratedFirstSuggestion(false);
      // Clear auto-save timer
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      clearCurrentSuggestion();
      clearPreloadedQueue(); // Cancel in-flight suggestion requests and clear preloaded queue
      console.log('✅ Cleared loaded and saved suggestions');
      
      // Clear meeting notepad
      setMeetingNotes('');
      setMeetingNotesImages([]);
      setMeetingNotesImageTranscripts([]);
      setTranscriptionNotes('');
      // Clear saved meeting state and timers
      setSavedMeetingId(null);
      if (createSavedMeetingTimerRef.current) {
        clearTimeout(createSavedMeetingTimerRef.current);
        createSavedMeetingTimerRef.current = null;
      }
      if (updateSavedMeetingTimerRef.current) {
        clearInterval(updateSavedMeetingTimerRef.current);
        updateSavedMeetingTimerRef.current = null;
      }
      if (meetingNotesSaveTimerRef.current) {
        clearTimeout(meetingNotesSaveTimerRef.current);
        meetingNotesSaveTimerRef.current = null;
      }
      savedMeetingIdRef.current = null;
      clearContinueResumeContext();
      console.log('✅ Cleared saved meeting state');
      
      // Clear fact check and explain history
      setFactCheckHistory([]);
      setExplainHistory([]);
      clearFactCheck();
      clearExplain();
      console.log('✅ Cleared fact checks and explanations');
      
      // Reset sub-tabs to current view
      setSuggestionsSubTab('current');
      setFactCheckSubTab('current');
      setExplainSubTab('current');
      console.log('✅ Reset sub-tabs to current view');
      
      // Switch to transcript tab
      setActiveTab('transcript');
      
      // Clear selected context from global context
      setSelectedContextId('');
      
      hasLoadedActiveMeetingRef.current = null;
      setActiveMeeting(null);
      // Clear from local storage
      await AsyncStorage.multiRemove([
        'finalTranscripts',
        'fullTranscript', 
        'queueCards',
        'speakersSpoken',
        'usedTitles',
        'factCheckHistory',
        'explainHistory'
      ]);
      
      console.log('✅ Session cleared successfully - All data removed');
    } catch (error) {
      console.error('❌ Error clearing session:', error);
    }
  };

  useEffect(() => {
    registerDraftSessionEndIfMatch(async (draftId: string) => {
      if (!draftId) return;
      const sid = savedMeetingIdRef.current;
      const aid = activeMeetingIdRef.current;
      if (sid !== draftId) return;
      if (aid != null && aid !== '' && aid !== draftId) return;
      try {
        await stopListening();
      } catch (e) {
        console.error('stopListening (draft delete cleanup)', e);
      }
      setShowMeetingEndModal(false);
      setMeetingEndMode('actions');
      await clearSession();
    });
    return () => registerDraftSessionEndIfMatch(null);
  }, [stopListening, clearSession]);

  const handleReconnect = async () => {
    try {
      console.log('🔄 Silent reconnect attempt...');
      await initializeAudioService();
      connectWebSocket();
    } catch (error) {
      console.error('🔄 Reconnection attempt failed, will retry:', error);
    }
  };

  useEffect(() => {
    handleReconnectRef.current = handleReconnect;
  }, [handleReconnect]);

  const handleShowMore = useCallback(
    async (meetingId: string) => {
      if (isListening) {
        showAppAlert(
          t('alerts.alreadyListening'),
          t('alerts.pauseCurrentMeeting'),
          [{ text: t('common.continue') }],
          { icon: <AudioLinesIcon size={44} color="#FFFFFF" /> }
        );
        return;
      }
      const row = meetings.find((m) => m.id === meetingId);
      try {
        if (row?.isSavedMeeting) {
          router.push(`/meeting-details?id=${meetingId}&saved=1` as any);
        } else {
          router.push(`/meeting-details?id=${meetingId}` as any);
        }
      } catch (error) {
        console.error('❌ Error opening meeting:', error);
      }
    },
    [router, meetings, isListening, t]
  );

  afkRuntimeRef.current = {
    appendAfkEntry(entry: AfkTranscriptEntry) {
      const key = afkEntryDedupeKey(entry.timestamp, entry.speaker, entry.text);
      if (!entry.timestamp || !String(entry.text).trim()) return;
      if (afkDedupeKeysRef.current.has(key)) return;
      afkDedupeKeysRef.current.add(key);
      setAfkTranscriptEntries((prev) => [...prev, entry]);
    },
    onAfkStarted(data: WebSocketMessage) {
      setIsAfkActionPending(false);
      setIsAfkMode(true);
      const startedAt = data.startedAt ?? new Date().toISOString();
      setAfkSessions((prev) => [...prev, { startedAt, endedAt: null, entryCount: null }]);
    },
    onAfkEnded(data: WebSocketMessage) {
      setIsAfkActionPending(false);
      setIsAfkMode(false);
      const endedAt = data.endedAt ?? new Date().toISOString();
      const startedAt = data.startedAt;
      let entryCount: number | null =
        typeof data.entryCount === 'number'
          ? data.entryCount
          : data.entryCount != null && !Number.isNaN(Number(data.entryCount))
            ? Number(data.entryCount)
            : null;
      if ((entryCount == null || Number.isNaN(entryCount)) && startedAt) {
        entryCount = afkTranscriptEntriesRef.current.filter((e) => {
          const t = new Date(e.timestamp).getTime();
          return (
            t >= new Date(String(startedAt)).getTime() &&
            t <= new Date(endedAt).getTime()
          );
        }).length;
      }
      setAfkSessions((prev) => {
        if (prev.length === 0) return prev;
        const idx = prev.length - 1;
        const last = prev[idx];
        if (last.endedAt != null) return prev;
        const copy = [...prev];
        copy[idx] = {
          ...last,
          endedAt,
          entryCount: entryCount ?? last.entryCount ?? null,
        };
        return copy;
      });
    },
    onAfkSummaryGenerating() {
      setIsAfkActionPending(false);
      setIsAfkSummaryGenerating(true);
    },
    onAfkMissedSummary(data: WebSocketMessage) {
      setIsAfkActionPending(false);
      setIsAfkSummaryGenerating(false);
      const wim = data.whatDidIMiss ?? null;
      if (wim) setLatestAfkSummary(wim);
      const seen = new Set<string>();
      const merged: AfkTranscriptEntry[] = [];
      const push = (e: AfkTranscriptEntry) => {
        const k = afkEntryDedupeKey(e.timestamp, e.speaker, e.text);
        if (seen.has(k)) return;
        seen.add(k);
        merged.push(e);
      };
      for (const e of afkTranscriptEntriesRef.current) push(e);
      const incoming = data.afkTranscriptEntries;
      if (Array.isArray(incoming)) {
        for (const raw of incoming) {
          if (!raw || typeof raw !== 'object') continue;
          const o = raw as unknown as Record<string, unknown>;
          const ts = o.timestamp != null ? String(o.timestamp) : '';
          const txt = o.text != null ? String(o.text).trim() : '';
          if (!ts || !txt) continue;
          const sp = o.speaker;
          const speakerNum =
            typeof sp === 'number'
              ? sp
              : sp != null && String(sp).trim() !== '' && !Number.isNaN(Number(sp))
                ? Number(sp)
                : null;
          push({ timestamp: ts, speaker: speakerNum, text: txt });
        }
      }
      setAfkTranscriptEntries(merged);
      afkDedupeKeysRef.current = new Set(
        merged.map((e) => afkEntryDedupeKey(e.timestamp, e.speaker, e.text))
      );
      const win = data.afkWindow;
      if (win && typeof win === 'object') {
        const w = win as unknown as Record<string, unknown>;
        const sa = w.startedAt != null ? String(w.startedAt) : '';
        const ea = w.endedAt != null ? String(w.endedAt) : '';
        if (sa && ea) {
          setAfkSessions((prev) => {
            if (prev.length === 0) {
              return [
                {
                  startedAt: sa,
                  endedAt: ea,
                  entryCount:
                    typeof w.entryCount === 'number' ? w.entryCount : merged.length,
                },
              ];
            }
            const copy = [...prev];
            const last = copy[copy.length - 1];
            if (last && !last.endedAt && last.startedAt === sa) {
              copy[copy.length - 1] = {
                ...last,
                endedAt: ea,
                entryCount:
                  typeof w.entryCount === 'number' ? w.entryCount : merged.length,
              };
              return copy;
            }
            return [
              ...copy,
              {
                startedAt: sa,
                endedAt: ea,
                entryCount:
                  typeof w.entryCount === 'number' ? w.entryCount : merged.length,
              },
            ];
          });
        }
      }
      setAfkCatchupModalData({
        whatDidIMiss: wim,
        entries: merged,
        window: data.afkWindow,
      });
      setShowAfkCatchupModal(true);
    },
  };

  if (isLoadingMeetingFromHistory) {
    // Show simple loader for meeting loading
    return (
      <LinearGradient
        colors={[
          '#0A0A0A', 
          'rgb(4, 30, 34)',    
          '#0A0A0A',  
        ]}
        locations={[0, 0.25, 0.65]}      
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.container}
      >
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#0D9488" />
          <AppText style={styles.loadingText}>{t('meeting.loadingMeeting')}</AppText>
        </View>
      </LinearGradient>
    );
  }
  // Connection is managed silently in the background - no blocking UI for disconnections.

  
  return (
    <LinearGradient
      colors={[
        '#0A0A0A', 
        'rgb(4, 30, 34)',    
        '#0A0A0A',  
      ]}
      locations={[0, 0.25, 0.65]}      
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
      style={styles.container}
    >
      <>
      {/* Header */}
      <View style={[
        styles.heroContent, 
        { paddingTop: insets.top}
      ]}>
        
        {forcedShowMain && (
          <>
          {/* Only show logo, PersonalityButton, and Start Listening when NO meeting is active */}
            <View style={styles.headerLeft}>
              <Image 
                source={require('@/assets/images/logo.png')}
                style={styles.headerLogo}
                resizeMode="contain"
              />
            </View>
            <AppText style={styles.heroGreeting}>
              {(() => {
                const first = user?.name?.split(' ')[0]?.trim();
                return first
                  ? t('meeting.hiGreeting', { name: first })
                  : t('meeting.hiGreetingShort');
              })()}
            </AppText>
            
            {((!isListening && !isPaused) || isStartingSessionFromHome) && (
              <>
                <AppText variant="h2" style={styles.heroTitle}>
                  {t('meeting.readyToStart')}
                </AppText>
                
                <AppText style={styles.heroSubtitle}>
                  {t('meeting.tapStartWhen')}
                </AppText>

                <TouchableOpacity
                  style={[
                    styles.startSessionButton,
                    (!isConnected || isStartingSessionFromHome) && styles.startSessionButtonDisabled,
                  ]}
                  delayPressIn={0}
                  onPress={async () => {
                    setIsStartingSessionFromHome(true);
                    try {
                      const ok = await handleStartListening();
                      if (ok) {
                        setForcedShowMain(false);
                        setShowMeetingView(true);
                      }
                    } finally {
                      setIsStartingSessionFromHome(false);
                    }
                  }}
                  disabled={!isConnected || isStartingSessionFromHome}
                >
                  <AudioLinesIcon size={20} color="#FFFFFF" />
                  <AppText variant="h3" style={styles.startSessionButtonText}>{t('meeting.startSession')}</AppText>
                </TouchableOpacity>
              </>
            )}
            {(isListening || isPaused) && !isStartingSessionFromHome && (
              <>
                {/* Active Session Header */}
                <AppText variant="h2" style={styles.heroTitle}>
                  {t('meeting.listening')}
                </AppText>
                
                <TouchableOpacity
                  style={styles.backToNotesButton}
                  onPress={() => {
                    setForcedShowMain(false);
                    setShowMeetingView(true);
                    setActiveTab('transcript');
                  }}
                >
                  <View style={styles.recordingIndicator}>
                    <View style={styles.recordingDot} />
                    <AppText style={styles.recordingTime}>{meetingDuration || '0.00'}</AppText>
                  </View>
                  
                  <AppText style={styles.backToNotesText}>{t('meeting.backToMeeting')}</AppText>
                  <Ionicons name="chevron-forward" size={20} color="#0A0A0A" />
                </TouchableOpacity>
              </>
            )}
          </>
        )}
      </View>

      {/* Session Details - Only show when meeting is active */}
      {!forcedShowMain && (
        <>
        <View style={styles.sessionActiveContainer}>
          <AppText variant="h3" style={styles.sessionActiveTitle}>{t('meeting.activeSession')}</AppText>
        </View>
        <View style={styles.sessionDetailsContainer}>
          <View style={styles.sessionDetailRow}>
            <CalendarDaysIcon size={16} color="#BBBBBB" />
            <AppText variant="body" style={styles.sessionDetailText}>
              {(() => {
                const d = meetingStartTime ? new Date(meetingStartTime) : new Date();
                const datePart = d.toLocaleDateString(localeTag, {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                });
                const timePart = d.toLocaleTimeString(localeTag, {
                  hour: 'numeric',
                  minute: '2-digit',
                  ...(localeTag.startsWith('en') ? { hour12: true } : {}),
                });
                return `${datePart} - ${timePart}`;
              })()}
            </AppText>
          </View>
          <View style={styles.sessionDetailRow}>
            <Ionicons name="time-outline" size={16} color="#BBBBBB" />
            <AppText variant="body" style={styles.sessionDetailText}>
              {meetingDuration || '0.00'}
            </AppText>
          </View>
        </View>
        </>
      )}

      {forcedShowMain ? (
        <>
        <ScrollView 
          style={styles.mainScrollView}
          contentContainerStyle={styles.mainScrollContent}
          showsVerticalScrollIndicator={false}
        >

        {/* Success Message Display */}
        {successMessage ? (
          <View style={styles.successContainer}>
            <AppText variant="body" style={styles.successText}>{successMessage}</AppText>
            <TouchableOpacity onPress={() => setSuccessMessage('')}>
              <Ionicons name="close" size={20} color="#4ade80" />
            </TouchableOpacity>
          </View>
        ) : null}

      {/* Recent Meetings Section */}
      <View style={styles.recentSection}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleContainer}>
          <AppText variant="h3" style={styles.sectionTitle}>{t('recentSessions.recentSessions')}</AppText>
          <TouchableOpacity 
            style={styles.refreshButton}
            onPress={loadRecentMeetings}
          >
            <Ionicons name="refresh" size={14} color="#83FFF9" />
            <AppText variant="body" style={styles.refreshText}>{t('common.refresh')}</AppText>
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          onPress={() => router.push('/history')}
        >
          <AppText variant="body" style={styles.seeAllText}>{t('recentSessions.seeAll')}</AppText>
        </TouchableOpacity>
      </View>

        {loadingMeetings ? (
          <View style={styles.recentLoading}>
            <ActivityIndicator size="small" color="#0D9488" />
            <AppText variant="body" style={styles.recentLoadingText}>{t('common.loading')}</AppText>
          </View>
        ) : meetings.length === 0 ? (
          <View style={styles.recentEmpty}>
            {meetingsLoadError ? (
              <AppText variant="body" style={styles.recentEmptyText}>
                {t('recentSessions.failedToLoad')}
              </AppText>
            ) : (
              <>
                <AppText variant="body" style={styles.recentEmptyTitle}>
                  {t('recentSessions.noSessionsYet')}
                </AppText>
                <AppText variant="body" style={styles.recentEmptySubtitle}>
                  {t('recentSessions.startFirstConversation')}
                </AppText>
              </>
            )}
            {meetingsLoadError && (
              <TouchableOpacity
                style={styles.refreshButton}
                onPress={loadRecentMeetings}
              >
                <Ionicons name="refresh" size={14} color="#83FFF9" />
                <AppText variant="body" style={styles.refreshText}>{t('common.retry')}</AppText>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <View style={[styles.recentList, { paddingBottom: 24 + insets.bottom }]}>
              {meetings.map((meeting) => {
                const meetingDate = meeting.date ? new Date(meeting.date) : new Date();
                const formattedDate = meetingDate.toLocaleDateString(localeTag, {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                });
                const formattedTime = meetingDate.toLocaleTimeString(localeTag, {
                  hour: 'numeric',
                  minute: '2-digit',
                  ...(localeTag.startsWith('en') ? { hour12: true } : {}),
                });

                return (
                  <TouchableOpacity
                    key={meeting.id}
                    style={styles.recentItem}
                    onPress={() => handleShowMore(meeting.id)}
                  >
                    <View style={styles.recentItemHeader}>
                      <AppText variant="body" style={styles.recentItemDate}>
                        {formattedDate} – {formattedTime}
                      </AppText>
                    </View>
                    <AppText variant="body" style={styles.recentItemName} numberOfLines={1}>
                      {meeting.name && meeting.name !== 'Unsaved Meeting'
                        ? meeting.name
                        : t('meeting.meetingSession')}
                    </AppText>
                    {meeting.previewText ? (
                      <AppText variant="body" style={styles.recentItemDescription} numberOfLines={2}>
                        {meeting.previewText}
                      </AppText>
                    ) : meeting.description ? (
                      <AppText variant="body" style={styles.recentItemDescription} numberOfLines={2}>
                        {meeting.description}
                      </AppText>
                    ) : null}
                    {meeting.isSavedMeeting ? (
                      <View style={styles.recentInProgressBadge}>
                        <Ionicons name="time-outline" size={12} color="#FBBF24" />
                        <AppText variant="body" style={styles.recentInProgressText}>
                          {t('meeting.unsavedMeeting')}
                        </AppText>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
          </View>
        )}
      </View>
      </ScrollView>
      <GlobalHelpMenu />
        </>
      ) : (
        <>
      {/* Tab Navigation */}
      <ScrollView
        ref={tabNavigationScrollViewRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={tabScrollContentStyle}
        style={styles.tabScroll}
        overScrollMode="never"
        bounces={false}
      >
        <TouchableOpacity
          style={[
            styles.featureCard,
            styles.tabCard,
            activeTab === 'transcript' && styles.featureCardActive
          ]}
          onPress={() => handleTabChange('transcript')}
        >
          <AppText variant="body" style={[
            styles.featureCardTitle,
            activeTab === 'transcript' && styles.activeTabText
          ]} numberOfLines={1}>
            {t('meeting.transcript')}
          </AppText>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.featureCard,
            styles.tabCard,
            activeTab === 'suggestions' && styles.featureCardActive
          ]}
          onPress={() => handleTabChange('suggestions')}
        >
          <View style={styles.tabButtonContent}>
            <AppText variant="body" style={[
              styles.featureCardTitle,
              activeTab === 'suggestions' && styles.activeTabText
            ]} numberOfLines={1}>
              {t('meeting.suggestions')}
            </AppText>
            {hasGeneratedFirstSuggestion && (
              <View
                style={styles.statusDot}
              />
            )}
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.featureCard,
            styles.tabCard,
            activeTab === 'factCheck' && styles.featureCardActive
          ]}
          onPress={() => handleTabChange('factCheck')}
        >
          <View style={styles.tabButtonContent}>
            <AppText variant="body"  style={[
              styles.featureCardTitle,
              activeTab === 'factCheck' && styles.activeTabText
            ]} numberOfLines={1}>
              {t('meeting.factCheck')}
            </AppText>
            { factCheckData?.statements?.length && factCheckData.statements.length > 0 && (
              <View style={styles.statusDot} />
            )}
            {!hasPremiumAccess && (
              <Ionicons 
                name="ribbon" 
                size={12} 
                color="#fbbf24" 
                style={styles.crownIcon}
              />
            )}
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.featureCard,
            styles.tabCard,
            activeTab === 'explain' && styles.featureCardActive
          ]}
          onPress={() => handleTabChange('explain')}
        >
          <View style={styles.tabButtonContent}>
            <AppText variant="body" style={[
              styles.featureCardTitle,
              activeTab === 'explain' && styles.activeTabText
            ]} numberOfLines={1}>
              {t('meeting.explain')}
            </AppText>
            {!hasPremiumAccess && (
              <Ionicons 
                name="ribbon" 
                size={12} 
                color="#fbbf24" 
                style={styles.crownIcon}
              />
            )}
          </View>
        </TouchableOpacity>
      </ScrollView>

      {/* Tab Content - Horizontal ScrollView with paging */}
      <ScrollView
        ref={tabScrollViewRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
        onMomentumScrollEnd={handleTabScroll}
        onScrollEndDrag={handleScrollEndDrag}
        style={styles.tabContent}
        contentContainerStyle={{ flexDirection: 'row' }}
      >
        {/* Transcript Tab */}
        <View style={{ width: screenWidth, backgroundColor: 'transparent' }}>
          <View ref={transcriptPanelRef} 
            style={styles.transcriptSection}
          >
          <View style={styles.transcriptDivider} />
          <ScrollView 
            ref={transcriptScrollViewRef}
            style={styles.transcriptScroll}
            contentContainerStyle={
              finalTranscripts.length === 0 
                ? styles.transcriptContentContainerEmpty 
                : styles.transcriptContentContainer
            }
            keyboardShouldPersistTaps="always"
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
          >
            {transcript.trim().length > 0 && finalTranscripts.length === 0 ? (
              // Intermediate state: partial transcript exists but no final transcript yet
              <View style={styles.emptyTranscriptContainer}>
                <View style={styles.emptyTranscript}>
                  <ActivityIndicator size="small" color="#0D9488" style={{ marginBottom: 8 }} />
                  <AppText variant="body" style={styles.emptyText}>{t('meeting.processingTranscription')}</AppText>
                </View>
              </View>
            ) : finalTranscripts.length === 0 ? (
              // Initial state: no transcripts at all
              <View style={styles.emptyTranscriptContainer}>
                <View style={styles.emptyTranscript}>
                  <AppText variant="body" style={styles.emptyText}>{t('meeting.noTranscriptYet')}</AppText>
                  <AppText variant="body" style={styles.emptySubtext}>
                    {t('meeting.startListeningForTranscript')}
                  </AppText>
                </View>
              </View>
            ) : (
              <View style={styles.transcriptContent}>
                {finalTranscripts.map((transcriptItem, index) => {
                  const isCurrent = index === currentTranscriptIndex;
                  // Use elapsedSeconds computed at ingestion when available; otherwise fallback
                  let timestampSeconds: number;
                  if (transcriptItem.elapsedSeconds != null && transcriptItem.elapsedSeconds >= 0 && transcriptItem.elapsedSeconds < 86400) {
                    timestampSeconds = Math.floor(transcriptItem.elapsedSeconds);
                  } else if (transcriptItem.timestamp && meetingStartTime) {
                    try {
                      const transcriptTime = new Date(transcriptItem.timestamp).getTime();
                      const startTime = typeof meetingStartTime === 'number' ? meetingStartTime : new Date(meetingStartTime).getTime();
                      if (!isNaN(transcriptTime) && !isNaN(startTime)) {
                        let effectiveElapsed = transcriptTime - startTime - totalPausedTime;
                        if (isPaused && pausedAt) effectiveElapsed -= Date.now() - pausedAt;
                        const seconds = Math.floor(effectiveElapsed / 1000);
                        timestampSeconds = seconds >= 0 && seconds < 86400 ? seconds : index * 15;
                      } else {
                        timestampSeconds = index * 15;
                      }
                    } catch {
                      timestampSeconds = index * 15;
                    }
                  } else {
                    timestampSeconds = index * 15;
                  }
                  return (
                    <View 
                      key={`${index}-${transcriptItem.timestamp}`} 
                      style={styles.transcriptItemWithTimestamp}
                    >
                      <TouchableOpacity style={styles.timestampButton}>
                        <AppText variant="body" style={styles.timestampText}>
                          {formatSecondsToTimestamp(timestampSeconds)}
                        </AppText>
                      </TouchableOpacity>
                      <View style={styles.transcriptTextContainer}>
                        <AppText variant="body"
                          style={[
                            styles.transcriptText,
                            isCurrent && styles.currentTranscriptText,
                          ]}
                        >
                          {transcriptItem.text}
                        </AppText>
                      </View>
                    </View>
                  );
                })}
                {isListening && !isPaused && (
                  <View style={styles.transcriptItemWithTimestamp}>
                    <TouchableOpacity style={styles.timestampButton}>
                      <AppText variant="body" style={styles.timestampText}>
                        {meetingDuration ? meetingDuration.replace(':', '.') : '0.00'}
                      </AppText>
                    </TouchableOpacity>
                    <View style={styles.transcriptTextContainer}>
                      <AppText variant="body" style={[styles.transcriptText, styles.listeningText]}>
                        {t('meeting.listeningDots')}
                      </AppText>
                    </View>
                  </View>
                )}
              </View>
            )}
          </ScrollView>
                </View>
        </View>

        {/* Suggestions Tab */}
        <View style={{ width: screenWidth }}>
          <View ref={suggestionsPanelRef} 
            style={styles.factCheckContainer}
            >
            {/* Sub-tabs for Current/History */}
            <View style={styles.subTabContainer}>
              <TouchableOpacity
                style={[styles.subTab, suggestionsSubTab === 'current' && styles.subTabActive]}
                onPress={() => setSuggestionsSubTab('current')}
              >
                <AppText variant="body" style={[styles.subTabText, suggestionsSubTab === 'current' && styles.subTabTextActive]}>
                  {t('suggestions.current')}
                          </AppText>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.subTab, suggestionsSubTab === 'history' && styles.subTabActive]}
                onPress={() => setSuggestionsSubTab('history')}
              >
                <AppText variant="body" style={[styles.subTabText, suggestionsSubTab === 'history' && styles.subTabTextActive]}>
                  {t('suggestions.historyWithCount', { count: savedSuggestions.length })}
                </AppText>
              </TouchableOpacity>
            </View>

            {/* Current Tab Content */}
            {suggestionsSubTab === 'current' ? (
              currentSuggestion ? (
                <View
                    style={styles.factCheckContainerContent}
                  >
                  <ScrollView style={styles.factCheckContent} showsVerticalScrollIndicator={false}>
                    <View style={styles.factCheckCard}>
                      
                      <AppText variant="body" style={[styles.factCheckAssessment, transcriptTypography.suggestionTitle]}>{currentSuggestion.title}</AppText>
                      <AppText variant="body" style={[styles.statementText, transcriptTypography.suggestionSummary]}>{currentSuggestion.summary}</AppText>
                      
                      {/* Save and Ignore buttons */}
                      <View style={styles.suggestionActions}>
                   <TouchableOpacity 
                     style={[styles.suggestionButton, styles.saveSuggestionButton]} 
                     onPress={() => {
                       // Clear auto-save timer when manually saving
                       if (autoSaveTimerRef.current) {
                         clearTimeout(autoSaveTimerRef.current);
                         autoSaveTimerRef.current = null;
                       }
                       handleSaveSuggestion(currentSuggestion);
                     }}
                   >
                    <Ionicons name="bookmark" size={16} color="#ffffff" />
                    <AppText variant="body" style={[styles.suggestionButtonText, styles.saveSuggestionButtonText]}>{t('common.save')}</AppText>
                  </TouchableOpacity>
                        
                   <TouchableOpacity 
                     style={[styles.suggestionButton, styles.ignoreSuggestionButton]} 
                     onPress={() => {
                       console.log('🚫 Ignoring suggestion:', currentSuggestion.title);
                       // Clear auto-save timer when manually ignoring
                       if (autoSaveTimerRef.current) {
                         clearTimeout(autoSaveTimerRef.current);
                         autoSaveTimerRef.current = null;
                       }
                       // Immediately clear current suggestion to show loading state
                       clearCurrentSuggestion();
                       removeSuggestion(currentSuggestion.id);
                       // Get next suggestion (from queue or background, or generate new)
                       setTimeout(() => getNextSuggestion(), 100);
                     }}
                   >
                          <Ionicons name="close" size={16} color="#D2D2D2" />
                          <AppText variant="body" style={[styles.suggestionButtonText, styles.ignoreButtonText]}>{t('suggestions.ignore')}</AppText>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </ScrollView>
                    </View>
              ) : isGeneratingSuggestion ? (
                <View style={styles.suggestionLoading}>
                  <ActivityIndicator size="large" color="#0D9488" />
                </View>
              ) : (isListening && (savedSuggestions.length > 0 || hasGeneratedFirstSuggestion) && !currentSuggestion) ? (
                // If we're listening AND (have saved suggestions OR have generated first), show loading
                // This prevents showing the empty state after save/ignore - NEVER show empty state while meeting is active
                <View style={styles.suggestionLoading}>
                  <ActivityIndicator size="large" color="#0D9488" />
                </View>
              ) : suggestionError ? (
          <View style={styles.factCheckContainer}>
                  <View style={styles.factCheckHeader}>
                    <Ionicons name="alert-circle" size={24} color="#ef4444" />
                    <AppText variant="body" style={styles.factCheckTitle}>{t('common.error')}</AppText>
                  </View>
                  <View style={styles.factCheckCard}>
                    <AppText variant="body" style={[styles.factCheckAssessment, transcriptTypography.suggestionTitle]}>{t('suggestions.errorGenerating')}</AppText>
                    <AppText variant="body" style={[styles.statementText, transcriptTypography.suggestionSummary]}>{suggestionError}</AppText>
                  </View>
                </View>
              ) : (isListening && currentTranscriptionText.trim() && !currentSuggestion && !isGeneratingSuggestion) ? (
                // Show loading when listening AND we have transcription AND waiting for auto-generation
                <View style={styles.suggestionLoading}>
                  <ActivityIndicator size="large" color="#0D9488" />
                </View>
              ) : isListening && !currentTranscriptionText.trim() ? (
                // When listening but no transcription yet, show minimal waiting state (not full empty state)
                <View style={styles.emptyState}>
                  <Ionicons name="mic-outline" size={48} color="#D2D2D2" />
                  <AppText variant="body" style={styles.emptyText}>{t('suggestions.startSpeaking')}</AppText>
                  <AppText variant="body" style={styles.emptySubtext}>{t('suggestions.generateAsYouSpeak')}</AppText>
                </View>
              ) : (
                <View style={styles.emptyState}>
                  <Ionicons
                    name="bulb-outline"
                    size={48}
                    color="#D2D2D2"
                  />
                  <AppText variant="body" style={styles.emptyText}>
                    {!currentTranscriptionText.trim()
                      ? t('suggestions.startListening')
                      : t('suggestions.generateFirstSuggestion')}
                  </AppText>
                  <AppText variant="body" style={styles.emptySubtext}>
                    {!currentTranscriptionText.trim()
                      ? t('suggestions.startSpeakingToGenerate')
                      : t('suggestions.useButtonBelow')}
                  </AppText>
                  <TouchableOpacity
                    style={styles.actionButton}
                    onPress={() => {
                      console.log('🔄 First suggestion generation requested');
                      generateSuggestion(true);
                    }}
                    disabled={isGeneratingSuggestion || !currentTranscriptionText.trim()}
                  >
                    <Ionicons name="bulb" size={20} color="#175E5C" />
                    <AppText variant="body" style={styles.actionButtonText}>
                      {isGeneratingSuggestion ? t('suggestions.generating') : t('suggestions.generateSuggestion')}
                    </AppText>
                  </TouchableOpacity>
                </View>
              )
            ) : (
              /* History Tab Content */
              <ScrollView style={styles.factCheckContent}>
                {savedSuggestions.length === 0 ? (
                  <View style={styles.factCheckCard}>
                    <Ionicons name="time-outline" size={24} color="#6b7280" />
                    <AppText variant="body" style={[styles.factCheckAssessment, transcriptTypography.suggestionTitle]}>{t('suggestions.noSavedSuggestions')}</AppText>
                    <AppText variant="body" style={[styles.statementText, transcriptTypography.suggestionSummary]}>{t('suggestions.savedSuggestionsAppear')}</AppText>
                  </View>
                ) : (
                  savedSuggestions.map((suggestion, index) => (
                    <View key={suggestion.id || index} style={styles.factCheckCard}>
                      <View style={styles.cardHeader}>
                        <AppText variant="body" style={styles.cardPriority}>{suggestion.priority}</AppText>
                      </View>
                      <AppText variant="body" style={[styles.factCheckAssessment, transcriptTypography.suggestionTitle]}>{suggestion.title}</AppText>
                      <AppText variant="body" style={[styles.statementText, transcriptTypography.suggestionSummary]}>{suggestion.summary}</AppText>
                    </View>
                  ))
                )}
              </ScrollView>
            )}
          </View>
        </View>

        {/* Fact Check Tab */}
        <View style={{ width: screenWidth }}>
          <View ref={factCheckPanelRef} 
          style={styles.factCheckContainer}
           >
            {/* Sub-tabs for Current/History */}
            <View style={styles.subTabContainer}>
              <TouchableOpacity
                style={[styles.subTab, factCheckSubTab === 'current' && styles.subTabActive]}
                onPress={() => setFactCheckSubTab('current')}
              >
                <AppText variant="body" style={[styles.subTabText, factCheckSubTab === 'current' && styles.subTabTextActive]}>
                  {t('suggestions.current')}
                </AppText>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.subTab, factCheckSubTab === 'history' && styles.subTabActive]}
                onPress={() => setFactCheckSubTab('history')}
              >
                <AppText variant="body" style={[styles.subTabText, factCheckSubTab === 'history' && styles.subTabTextActive]}>
                  {t('suggestions.historyWithCount', { count: factCheckHistory.length })}
                </AppText>
              </TouchableOpacity>
              </View>

            {/* Current Tab Content */}
            {factCheckSubTab === 'current' ? (
              factCheckData ? (
              <View style={styles.factCheckContainerContent}>
                <ScrollView
                  style={styles.factCheckContent}
                  keyboardShouldPersistTaps="always"
                  nestedScrollEnabled
                  showsVerticalScrollIndicator={false}
                >
                <View style={styles.factCheckHeader}>
                  <Ionicons name="checkmark-circle" size={24} color="#0D9488" />
                  <AppText variant="body" style={styles.factCheckTitle}>{t('factCheck.factCheckResults')}</AppText>
                  <View style={styles.factCheckActions}>
                    <TouchableOpacity 
                      style={styles.actionButtonResult}
                      onPress={() => {
                        saveFactCheckToHistory(factCheckData);
                        console.log('✅ Fact check saved to history');
                      }}
                      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    >
                      <Ionicons name="bookmark-outline" size={18} color="#0D9488" />
                    </TouchableOpacity>
                  <TouchableOpacity 
                    style={styles.actionButtonResult}
                    onPress={clearFactCheck}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  >
                    <Ionicons name="close" size={20} color="#D2D2D2" />
                  </TouchableOpacity>
                </View>
                </View>
                
                
                <View style={styles.statementsContainer}>
                  <AppText variant="body" style={styles.statementsTitle}>{t('factCheck.individualStatements')}</AppText>
                  {factCheckData.statements.map((statement, index) => (
                    <View key={index} style={styles.statementCard}>
                      <View style={styles.statementHeader}>
                        <Ionicons 
                          name={statement.is_accurate ? "checkmark-circle" : "close-circle"} 
                          size={20} 
                          color={statement.is_accurate ? "#0D9488" : "#ef4444"} 
                        />
                        <AppText variant="body" style={styles.confidenceLabel}>
                          {t('factCheck.confidenceLevel', { level: statement.confidence })}
                        </AppText>
                      </View>
                      <AppText variant="body" style={[styles.statementText, transcriptTypography.statementText]}>{statement.statement}</AppText>
                      <AppText variant="body" style={[styles.explanationText, transcriptTypography.explanationText]}>{statement.explanation}</AppText>
                    </View>
                  ))}
                </View>
              </ScrollView>
              </View>
            ) : isFactChecking ? (
              <View style={styles.loadingState}>
                <ActivityIndicator size="large" color="#0D9488" />
                <AppText variant="body" style={styles.loadingText}>{t('factCheck.factCheckingTranscription')}</AppText>
                <AppText variant="body" style={styles.loadingSubtext}>{t('factCheck.analyzingStatements')}</AppText>
              </View>
            ) : factCheckError ? (
              <View style={styles.emptyState}>
                <Ionicons name="alert-circle-outline" size={48} color="#ef4444" />
                <AppText variant="body" style={styles.emptyText}>{t('factCheck.factCheckFailed')}</AppText>
                <AppText variant="body" style={styles.emptySubtext}>{factCheckError}</AppText>
                <TouchableOpacity 
                  style={styles.factCheckRetryButton}
                  onPress={handleFactCheckClick}
                >
                  <AppText variant="body" style={styles.factCheckRetryButtonText}>{t('common.retry')}</AppText>
                </TouchableOpacity>
              </View>
            ) : !currentTranscriptionText.trim() && !isListening ? (
              <View style={styles.emptyState}>
                <AppText variant="body" style={styles.emptyText}>{t('factCheck.startListeningToFactCheck')}</AppText>
                <AppText variant="body" style={styles.emptySubtext}>{t('factCheck.clickButtonToFactCheck')}</AppText>
              </View>
            ) : !currentTranscriptionText.trim() ? (
              <View style={styles.emptyState}>
                <Ionicons name="document-outline" size={48} color="#D2D2D2" />
                <AppText variant="body" style={styles.emptyText}>{t('factCheck.noTranscriptionYet')}</AppText>
                <AppText variant="body" style={styles.emptySubtext}>{t('factCheck.startSpeakingForFactCheck')}</AppText>
              </View>
            ) : (
              <View style={styles.emptyState}>
                <Ionicons name="checkmark-circle-outline" size={48} color="#D2D2D2" />
                <AppText variant="body" style={styles.emptyText}>{t('factCheck.readyToFactCheck')}</AppText>
                <AppText variant="body" style={styles.emptySubtext}>{t('factCheck.clickBelowToFactCheck')}</AppText>
                <TouchableOpacity 
                  style={[styles.actionButton, !hasPremiumAccess && styles.actionButtonDisabled]}
                  delayPressIn={0}
                  onPress={handleFactCheckClick}
                  activeOpacity={0.85}  
                  disabled={isPremiumChecking}
                >
                  <Ionicons name={hasPremiumAccess ? 'checkmark-circle' : 'star'} size={20} color="#D2D2D2" />
                  <AppText variant="body" style={styles.actionButtonText}>{hasPremiumAccess ? t('factCheck.factCheckNow') : t('premium.premiumRequired')}</AppText>
                </TouchableOpacity>
              </View>
            )
            ) : (
              /* History Tab Content */
              <ScrollView
                style={styles.factCheckContent}
                keyboardShouldPersistTaps="always"
                nestedScrollEnabled
              >
                {factCheckHistory.length === 0 ? (
                  <View style={styles.emptyState}>
                    <Ionicons name="time-outline" size={48} color="#D2D2D2" />
                    <AppText variant="body" style={styles.emptyText}>{t('factCheck.noHistoryYet')}</AppText>
                    <AppText variant="body" style={styles.emptySubtext}>{t('factCheck.savedFactChecksAppear')}</AppText>
                  </View>
                ) : (
                  factCheckHistory.map((item) => (
                    <View key={item.id} style={styles.historyItem}>
                      <View style={styles.historyItemHeader}>
                        <AppText variant="body" style={styles.historyTimestamp}>{formatTimestamp(item.timestamp)}</AppText>
                        <TouchableOpacity
                          onPress={() => {
                            const newHistory = factCheckHistory.filter(h => h.id !== item.id);
                            setFactCheckHistory(newHistory);
                            AsyncStorage.setItem('factCheckHistory', JSON.stringify(newHistory));
                          }}
                        >
                          <Ionicons name="trash-outline" size={18} color="#ef4444" />
                        </TouchableOpacity>
                      </View>
                      
                      <View style={styles.statementsContainer}>
                        <AppText variant="body" style={styles.statementsTitle}>{t('factCheck.individualStatements')}</AppText>
                        {item.data.statements.map((statement: any, index: number) => (
                          <View key={index} style={styles.statementCard}>
                            <View style={styles.statementHeader}>
                              <Ionicons 
                                name={statement.is_accurate ? "checkmark-circle" : "close-circle"} 
                                size={20} 
                                color={statement.is_accurate ? "#10b981" : "#ef4444"} 
                              />
                              <AppText variant="body" style={styles.confidenceLabel}>
                                {t('factCheck.confidenceLevel', { level: statement.confidence })}
                              </AppText>
                            </View>
                            <AppText variant="body" style={[styles.statementText, transcriptTypography.statementText]}>{statement.statement}</AppText>
                            <AppText variant="body" style={[styles.explanationText, transcriptTypography.explanationText]}>{statement.explanation}</AppText>
                          </View>
                        ))}
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>
            )}
          </View>
        </View>

        {/* Explain Tab */}
        <View style={{ width: screenWidth }}>
          <View ref={explainPanelRef} style={styles.explainContainer}>
            {/* Sub-tabs for Current/History */}
            <View style={styles.subTabContainer}>
              <TouchableOpacity
                style={[styles.subTab, explainSubTab === 'current' && styles.subTabActive]}
                onPress={() => setExplainSubTab('current')}
              >
                <AppText variant="body" style={[styles.subTabText, explainSubTab === 'current' && styles.subTabTextActive]}>
                  {t('suggestions.current')}
                </AppText>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.subTab, explainSubTab === 'history' && styles.subTabActive]}
                onPress={() => setExplainSubTab('history')}
              >
                <AppText variant="body" style={[styles.subTabText, explainSubTab === 'history' && styles.subTabTextActive]}>
                  {t('suggestions.historyWithCount', { count: explainHistory.length })}
                </AppText>
              </TouchableOpacity>
              </View>

            {/* Current Tab Content */}
            {explainSubTab === 'current' ? (
              explainData ? (
              <View style={styles.factCheckContainerContent}>
                <ScrollView
                  style={styles.factCheckContainerContent}
                  contentContainerStyle={styles.explainScrollInner}
                  keyboardShouldPersistTaps="always"
                  nestedScrollEnabled
                  showsVerticalScrollIndicator={false}
                >
                <View style={styles.explainHeader}>
                  <Ionicons name="help-circle" size={24} color="#6366f1" />
                  <AppText style={styles.explainTitle}>{t('explain.explanationResults')}</AppText>
                  <View style={styles.factCheckActions}>
                    <TouchableOpacity 
                      style={styles.actionButtonResult}
                      onPress={() => {
                        saveExplainToHistory(explainData);
                        console.log('✅ Explanation saved to history');
                      }}
                      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    >
                      <Ionicons name="bookmark-outline" size={18} color="#6366f1" />
                    </TouchableOpacity>
                  <TouchableOpacity 
                    style={styles.actionButtonResult}
                    onPress={clearExplain}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  >
                    <Ionicons name="close" size={20} color="rgba(255, 255, 255, 0.7)" />
                  </TouchableOpacity>
                </View>
                </View>
              
                
                <View style={styles.explanationsContainer}>
                  <AppText style={styles.explanationsTitle}>{t('explain.detailedExplanations')}</AppText>
                  {explainData.explanations.map((explanation, index) => (
                    <View key={index} style={styles.explanationCard}>
                      <View style={styles.explanationHeader}>
                        <Ionicons name="book" size={20} color="#6366f1" />
                        <AppText style={styles.conceptLabel}>{explanation.concept}</AppText>
                      </View>
                      <AppText style={styles.explanationCardText}>{explanation.explanation}</AppText>
                      {explanation.relevance ? (
                        <View style={styles.relevanceSection}>
                          <AppText style={styles.relevanceLabel}>{t('explain.relevance')}</AppText>
                          <AppText style={styles.relevanceText}>{explanation.relevance}</AppText>
                        </View>
                      ) : null}
                      {Array.isArray((explanation as any).key_takeaways) &&
                      (explanation as any).key_takeaways.length > 0 ? (
                        <View style={styles.relevanceSection}>
                          <AppText style={styles.takeawaysSectionHeading}>{t('explain.keyTakeaways')}</AppText>
                          {(explanation as any).key_takeaways.map((takeawayLine: string, ti: number) => (
                            <AppText key={ti} style={styles.relevanceText}>
                              {ti + 1}. {takeawayLine}
                            </AppText>
                          ))}
                        </View>
                      ) : null}
                    </View>
                  ))}
                </View>
              </ScrollView>
              </View>
            ) : isExplaining ? (
              <View style={styles.loadingState}>
                <ActivityIndicator size="large" color="#0D9488" />
                <AppText style={styles.loadingText}>{t('explain.explainingConcepts')}</AppText>
                <AppText style={styles.loadingSubtext}>{t('explain.analyzingTranscription')}</AppText>
              </View>
            ) : explainError ? (
              <View style={styles.emptyState}>
                <Ionicons name="alert-circle-outline" size={48} color="#ef4444" />
                <AppText style={styles.emptyText}>{t('explain.explanationFailed')}</AppText>
                <AppText style={styles.emptySubtext}>{explainError}</AppText>
                <TouchableOpacity 
                  style={styles.factCheckRetryButton}
                  onPress={handleExplainClick}
                >
                  <AppText style={styles.factCheckRetryButtonText}>{t('common.retry')}</AppText>
                </TouchableOpacity>
              </View>
            ) : !currentTranscriptionText.trim() && !isListening ? (
              <View style={styles.emptyState}>
                <AppText style={styles.emptyText}>{t('explain.startListeningToExplain')}</AppText>
                <AppText style={styles.emptySubtext}>{t('explain.clickButtonToExplain')}</AppText>
              </View>
            ) : !currentTranscriptionText.trim() ? (
              <View style={styles.emptyState}>
                <Ionicons name="document-outline" size={48} color="#D2D2D2" />
                <AppText style={styles.emptyText}>{t('factCheck.noTranscriptionYet')}</AppText>
                <AppText style={styles.emptySubtext}>{t('explain.startSpeakingForExplain')}</AppText>
              </View>
            ) : (
              <View style={styles.emptyState}>
                <Ionicons name="help-circle-outline" size={48} color="#D2D2D2" />
                <AppText style={styles.emptyText}>{t('explain.readyToExplainTitle')}</AppText>
                <AppText style={styles.emptySubtext}>{t('explain.clickBelowToExplain')}</AppText>
                <TouchableOpacity 
                  style={[styles.actionButton, !hasPremiumAccess && styles.actionButtonDisabled]}
                  delayPressIn={0}
                  onPress={handleExplainClick}
                  disabled={isPremiumChecking}
                >
                  <Ionicons name={hasPremiumAccess ? 'help-circle' : 'star'} size={20} color="#114644" />
                  <AppText style={styles.actionButtonText}>{hasPremiumAccess ? t('explain.explainNow') : t('premium.premiumRequired')}</AppText>
                </TouchableOpacity>
              </View>
            )
            ) : (
              /* History Tab Content */
              <ScrollView
                style={styles.explainContent}
                contentContainerStyle={styles.explainScrollInner}
                keyboardShouldPersistTaps="always"
                nestedScrollEnabled
              >
                {explainHistory.length === 0 ? (
                  <View style={styles.emptyState}>
                    <Ionicons name="time-outline" size={48} color="#D2D2D2" />
                    <AppText style={styles.emptyText}>{t('factCheck.noHistoryYet')}</AppText>
                    <AppText style={styles.emptySubtext}>{t('explain.savedExplanationsAppear')}</AppText>
                  </View>
                ) : (
                  explainHistory.map((item) => (
                    <View key={item.id} style={styles.historyItem}>
                      <View style={styles.historyItemHeader}>
                        <AppText style={styles.historyTimestamp}>{formatTimestamp(item.timestamp)}</AppText>
                        <TouchableOpacity
                          onPress={() => {
                            const newHistory = explainHistory.filter(h => h.id !== item.id);
                            setExplainHistory(newHistory);
                            AsyncStorage.setItem('explainHistory', JSON.stringify(newHistory));
                          }}
                        >
                          <Ionicons name="trash-outline" size={18} color="#ef4444" />
                        </TouchableOpacity>
                      </View>
                      <View style={styles.explanationsContainer}>
                        <AppText style={styles.explanationsTitle}>{t('explain.detailedExplanations')}</AppText>
                        {item.data.explanations.map((explanation: any, index: number) => (
                          <View key={index} style={styles.explanationCard}>
                            <View style={styles.explanationHeader}>
                              <Ionicons name="book" size={20} color="#6366f1" />
                              <AppText style={styles.conceptLabel}>{explanation.concept}</AppText>
                            </View>
                            <AppText style={styles.explanationCardText}>{explanation.explanation}</AppText>
                            {explanation.relevance ? (
                              <View style={styles.relevanceSection}>
                                <AppText style={styles.relevanceLabel}>{t('explain.relevance')}</AppText>
                                <AppText style={styles.relevanceText}>{explanation.relevance}</AppText>
                              </View>
                            ) : null}
                            {Array.isArray(explanation.key_takeaways) && explanation.key_takeaways.length > 0 ? (
                              <View style={styles.relevanceSection}>
                                <AppText style={styles.takeawaysSectionHeading}>{t('explain.keyTakeaways')}</AppText>
                                {explanation.key_takeaways.map((takeawayLine: string, ti: number) => (
                                  <AppText key={ti} style={styles.relevanceText}>
                                    {ti + 1}. {takeawayLine}
                                  </AppText>
                                ))}
                              </View>
                            ) : null}
                          </View>
                        ))}
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </ScrollView>

        {/* Bottom Controls - Action Buttons */}
        <View
          style={[
            styles.bottomDock,
            { paddingBottom: Math.max(22, insets.bottom + 10) },
          ]}
        >
          {/* Waveform row */}
          <View style={styles.waveRow}>
          <WaveformBars
              key={`${isPaused ? 'paused' : 'listening'}-${hasVoiceActivity ? 'on' : 'off'}`}
              isActive={isListening && !isPaused && hasVoiceActivity}
            />
            <AppText variant="body" style={styles.waveTime}>
                {meetingDuration ? meetingDuration.replace(':', '.') : '0.00'}
            </AppText>
            <WaveformBars
              key={`${isPaused ? 'paused1' : 'listening1'}-${hasVoiceActivity ? 'on' : 'off'}`}
              isActive={isListening && !isPaused && hasVoiceActivity}
            />
          </View>

          {(isListening || isPaused) ? (
            <TouchableOpacity
              style={[
                styles.afkBarButton,
                isAfkMode && styles.afkBarButtonActive,
                isAfkActionPending && styles.afkBarButtonPending,
              ]}
              onPress={handleAfkToggle}
              disabled={isAfkActionPending}
              activeOpacity={0.85}
            >
              <Ionicons name="cafe-outline" size={18} color="#FFFFFF" />
              <AppText variant="body" style={styles.afkBarButtonText}>
                {isAfkMode ? t('meeting.afkImBack') : t('meeting.afkGo')}
              </AppText>
              {isAfkSummaryGenerating ? (
                <ActivityIndicator size="small" color="#83FFF9" style={{ marginLeft: 8 }} />
              ) : null}
            </TouchableOpacity>
          ) : null}

          {/* Buttons row */}
          <View style={styles.controlsRow}>
            {/* Back */}
            <View style={styles.controlCol}>
              <TouchableOpacity style={styles.secondaryBtn} onPress={onBack}>
                <Ionicons name="return-up-back-outline" size={22} color="#FFFFFF" />
              </TouchableOpacity>
              <AppText style={styles.controlLabel}>{t('common.back')}</AppText>
            </View>

            {/* Done (stop) */}
            <View style={styles.controlCol}>
              <TouchableOpacity style={styles.primaryBtn} onPress={handleStopListening}>
                <View style={styles.primaryInner}>
                  <Ionicons name="stop" size={20} color="#EF4444" />
                </View>
              </TouchableOpacity>
              <AppText style={styles.controlLabel}>{t('meeting.stop')}</AppText>
            </View>

            {/* Pause/Play */}
            <View style={styles.controlCol}>
              <TouchableOpacity style={styles.secondaryBtn} onPress={handlePauseListening}>
                <Ionicons name={isPaused ? 'play' : 'pause'} size={22} color="#FFFFFF" />
              </TouchableOpacity>
              <AppText style={styles.controlLabel}>{isPaused ? t('meeting.play') : t('meeting.pause')}</AppText>
            </View>
          </View>
        </View>

        {/* After main session UI (touchable); before notepad overlay so sheets stay on top */}
        <GlobalHelpMenu />

        {/* Meeting Notepad - Swipe up to open, above bottom bar, available in all tabs */}
        {!forcedShowMain && (isListening || isPaused) && (
          <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
            <MeetingNotepad
              value={meetingNotes}
              onChangeText={setMeetingNotes}
              meetingId={savedMeetingId}
              onImageUrlSuccess={(url) => setMeetingNotesImages((prev) => [...prev, url])}
              onImageTranscriptEntry={(entry) =>
                setMeetingNotesImageTranscripts((prev) => [
                  ...prev,
                  {
                    imageUrl: entry.imageUrl,
                    transcribedText: entry.transcribedText,
                    ...(entry.shortDescription ? { shortDescription: entry.shortDescription } : {}),
                  },
                ])
              }
              transcriptionValue={transcriptionNotes}
              onTranscriptionChange={setTranscriptionNotes}
              premiumLocked={!hasPremiumAccess}
              onPremiumLockedPress={() => setShowPremiumModal(true)}
              liveAskAI={
                hasPremiumAccess
                  ? {
                      meetingId: savedMeetingId,
                      sessionActive: isListening || isPaused,
                      hasTranscript:
                        finalTranscripts.length > 0 ||
                        fullTranscript.length > 0 ||
                        transcriptionNotes.trim().length > 0,
                    }
                  : undefined
              }
            />
          </View>
        )}
      </>
      )}
    </>

      {/* Save Meeting Modal */}
      <Modal
        visible={showSaveMeetingModal}
        transparent={true}
        animationType="slide"
        onRequestClose={handleSaveMeetingCancel}
      >
        <KeyboardAvoidingView 
          style={styles.saveMeetingModalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
        >
          <View style={styles.saveMeetingModalContainer}>
            <View style={styles.saveMeetingModalContent}>
              <AppText style={styles.saveMeetingModalTitle}>{t('meeting.saveMeeting')}</AppText>
              <AppText style={styles.saveMeetingModalSubtitle}>{t('meeting.enterMeetingName')}</AppText>
              
              <AppTextInput
                style={styles.saveMeetingModalInput}
                placeholder={t('meeting.meetingNamePlaceholder')}
                placeholderTextColor="#7A7A7A"
                value={meetingNameInput}
                onChangeText={setMeetingNameInput}
                autoFocus={true}
                onSubmitEditing={handleSaveMeetingConfirm}
              />
              
              <View style={styles.saveMeetingModalButtons}>
                <TouchableOpacity
                  style={[styles.saveMeetingModalButton, styles.saveMeetingModalCancelButton]}
                  onPress={handleSaveMeetingCancel}
                >
                  <AppText style={styles.saveMeetingModalCancelButtonText}>{t('common.cancel')}</AppText>
                </TouchableOpacity>
                
                <TouchableOpacity
                  style={[styles.saveMeetingModalButton, styles.saveMeetingModalSaveButton]}
                  onPress={handleSaveMeetingConfirm}
                >
                  <AppText style={styles.saveMeetingModalSaveButtonText}>{t('common.save')}</AppText>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Summary Screen - Modal so it covers tab bar (Home, Past Meetings, Context, Settings) */}
      <Modal
        visible={showSummaryModal}
        onRequestClose={closeSummaryModal}
        statusBarTranslucent
        presentationStyle="fullScreen"
        animationType="slide"
      >
        <GestureHandlerRootView style={{ flex: 1 }}>
        <View style={[styles.summaryModalOverlay, { paddingTop: insets.top }]}>
        <View style={[styles.modalContainer, { flex: 1 }]}>
          {isGeneratingSummary && !generatedSummary ? (
            <View style={styles.summaryGeneratingContainer}>
              {/* Column stack — do not use modalHeader here (it is row); row + title caused truncated title beside nav */}
              <View style={styles.summaryGeneratingHeaderWrap}>
                <View style={styles.summaryModalNavRow}>
                  <TouchableOpacity
                    onPress={closeSummaryModal}
                    style={styles.summaryModalBackButton}
                    accessibilityRole="button"
                    accessibilityLabel={t('common.back')}
                  >
                    <Ionicons name="chevron-back" size={28} color="#fff" />
                  </TouchableOpacity>
                  <View style={{ flex: 1 }} />
                  {effectiveSummaryMeetingId ? (
                    <TouchableOpacity
                      onPress={() => {
                        if (!pastMeetingIdForSummaryFeatures) {
                          showAppAlert(
                            t('premium.almostThere'),
                            t('premium.continueAndSave'),
                            [{ text: t('common.gotIt') }],
                            { icon: <Sparkles size={48} color="#0D9488" /> }
                          );
                          return;
                        }
                        setShowSummaryShareSheet(true);
                      }}
                      style={[
                        styles.summaryModalShareButton,
                        !pastMeetingIdForSummaryFeatures && { opacity: 0.5 },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={t('meeting.shareMeetingA11y')}
                      accessibilityHint={
                        pastMeetingIdForSummaryFeatures
                          ? undefined
                          : t('meeting.shareMeetingHintA11y')
                      }
                    >
                      <Ionicons name="share-outline" size={24} color="#fff" />
                    </TouchableOpacity>
                  ) : (
                    <View style={{ width: 40 }} />
                  )}
                </View>
                <View style={styles.summaryGeneratingTitleBlock}>
                  <AppText
                    style={[styles.summaryModalTitle, styles.summaryModalTitleLeft]}
                    numberOfLines={2}
                    ellipsizeMode="tail"
                  >
                    {(currentContextOption?.value ? currentContextOption.label : null) || summaryData?.title || t('meeting.summaryDefaultTitle')}
                  </AppText>
                </View>
              </View>

              <View style={styles.summaryGeneratingRowWrapper}>
                <View style={styles.summaryGeneratingRow}>
                  <ActivityIndicator size="small" color="#0D9488" />
                  <AppText style={styles.summaryLoadingText}>{t('meeting.generatingMeetingNotes')}</AppText>
                </View>
              </View>
            </View>
          ) : (
            <>
            <View style={styles.summaryModalNavRow}>
              <TouchableOpacity
                onPress={closeSummaryModal}
                style={styles.summaryModalBackButton}
                accessibilityRole="button"
                accessibilityLabel={t('common.back')}
              >
                <Ionicons name="chevron-back" size={28} color="#fff" />
              </TouchableOpacity>
              <View style={{ flex: 1 }} />
              {effectiveSummaryMeetingId ? (
                <TouchableOpacity
                  onPress={() => {
                    if (!pastMeetingIdForSummaryFeatures) {
                      showAppAlert(
                        t('premium.almostThere'),
                        t('premium.continueAndSave'),
                        [{ text: t('common.gotIt') }],
                        { icon: <Sparkles size={48} color="#0D9488" /> }
                      );
                      return;
                    }
                    setShowSummaryShareSheet(true);
                  }}
                  style={[
                    styles.summaryModalShareButton,
                    !pastMeetingIdForSummaryFeatures && { opacity: 0.5 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={t('meeting.shareMeetingA11y')}
                  accessibilityHint={
                    pastMeetingIdForSummaryFeatures
                      ? undefined
                      : t('meeting.shareMeetingHintA11y')
                  }
                >
                  <Ionicons name="share-outline" size={24} color="#fff" />
                </TouchableOpacity>
              ) : (
                <View style={{ width: 40 }} />
              )}
            </View>
            <View style={styles.summaryHeaderColumn}>
              <View style={styles.summaryTitleRow}>
                <AppText
                  style={[styles.summaryModalTitle, styles.summaryModalTitleLeft]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {summaryData?.title || t('meeting.summaryDefaultTitle')}
                </AppText>
              </View>
              <View style={styles.modalHeaderDateRow}>
                  {summaryData?.generated_at ? (
                    <View style={styles.modalHeaderDateWrap}>
                      <CalendarDaysIcon size={16} color="#E3E0E1" />
                      <AppText style={styles.modalDate}>
                        {new Date(summaryData.generated_at).toLocaleString(localeTag, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </AppText>
                    </View>
                  ) : null}
                  <View style={{ flex: 1 }} />
                  {summarySentimentPill ? (
                    <View style={[
                      styles.sentimentPill,
                      summarySentimentPill.mood === 'positive' && styles.sentimentPill_positive,
                      summarySentimentPill.mood === 'negative' && styles.sentimentPill_negative,
                      summarySentimentPill.mood === 'neutral' && styles.sentimentPill_neutral,
                    ]}>
                      <AppText style={styles.sentimentPillText}>{summarySentimentPill.label}</AppText>
                    </View>
                  ) : null}
                </View>
            </View>

          <View style={styles.summaryModalSavedBanner}>
            <Ionicons name="bookmark-outline" size={16} color="#57d6d2" />
            <AppText style={styles.summaryModalSavedBannerText}>
              {isGeneratingSummary
                ? t('meeting.summaryGeneratingBanner')
                : t('meeting.savedMeetingPastBanner')}
            </AppText>
          </View>

          {/* Success Message Display in Summary Modal */}
          {successMessage ? (
            <View style={styles.summaryModalSuccessContainer}>
              <Ionicons name="checkmark-circle" size={20} color="#57d6d2" />
              <AppText style={styles.summaryModalSuccessText}>{successMessage}</AppText>
              <TouchableOpacity onPress={() => setSuccessMessage('')}>
                <Ionicons name="close" size={20} color="#57d6d2" />
              </TouchableOpacity>
            </View>
          ) : null}

          <ScrollView 
            horizontal 
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ 
              flexDirection: 'row', 
              alignItems: 'center', 
              columnGap: 10,
              paddingHorizontal: 16,
              paddingRight: 40,
              paddingVertical: 6,
            }}
            style={{ 
              marginTop: 20,
              marginBottom: 20,
              flexGrow: 0, 
              flexShrink: 0,
            }}
            bounces={false}
            overScrollMode="never"
            nestedScrollEnabled={true}
          >
              <TouchableOpacity
                style={[styles.summaryTab, summaryActiveTab === 'summary' && styles.activeTab]}
                onPress={() => handleSummaryTabChange('summary')}
              >
                <View style={styles.summaryTabInner}>
                  <AppText style={[styles.tabText, summaryActiveTab === 'summary' && styles.activeTabText]}>
                    {t('meeting.summary')}
                  </AppText>
                  {!hasPremiumAccess ? (
                    <Ionicons name="ribbon" size={12} color="#fbbf24" style={styles.summaryTabLockIcon} />
                  ) : null}
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.summaryTab, summaryActiveTab === 'transcript' && styles.activeTab]}
                onPress={() => handleSummaryTabChange('transcript')}
              >
                <AppText style={[styles.tabText, summaryActiveTab === 'transcript' && styles.activeTabText]}>
                  {t('meeting.transcript')}
                </AppText>
              </TouchableOpacity>

              {showSummaryAfkTab ? (
                <TouchableOpacity
                  style={[styles.summaryTab, summaryActiveTab === 'afk' && styles.activeTab]}
                  onPress={() => handleSummaryTabChange('afk')}
                >
                  <AppText style={[styles.tabText, summaryActiveTab === 'afk' && styles.activeTabText]}>
                    {t('meeting.afkTab')}
                  </AppText>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity
                style={[styles.summaryTab, summaryActiveTab === 'suggestions' && styles.activeTab]}
                onPress={() => handleSummaryTabChange('suggestions')}
              >
                <AppText style={[styles.tabText, summaryActiveTab === 'suggestions' && styles.activeTabText]}>
                  {t('meeting.suggestionsWithCount', { count: summarySuggestions.length })}
                </AppText>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.summaryTab, summaryActiveTab === 'factChecks' && styles.activeTab]}
                onPress={() => handleSummaryTabChange('factChecks')}
              >
                <View style={styles.summaryTabInner}>
                  <AppText style={[styles.tabText, summaryActiveTab === 'factChecks' && styles.activeTabText]}>
                    {t('meeting.factChecksWithCount', { count: summaryFactChecks.length })}
                  </AppText>
                  {!hasPremiumAccess ? (
                    <Ionicons name="ribbon" size={12} color="#fbbf24" style={styles.summaryTabLockIcon} />
                  ) : null}
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.summaryTab, summaryActiveTab === 'explain' && styles.activeTab]}
                onPress={() => handleSummaryTabChange('explain')}
              >
                <View style={styles.summaryTabInner}>
                  <AppText style={[styles.tabText, summaryActiveTab === 'explain' && styles.activeTabText]}>
                    {t('meeting.explainWithCount', { count: summaryExplanations.length })}
                  </AppText>
                  {!hasPremiumAccess ? (
                    <Ionicons name="ribbon" size={12} color="#fbbf24" style={styles.summaryTabLockIcon} />
                  ) : null}
                </View>
              </TouchableOpacity>
            </ScrollView>

          <ScrollView
            style={[styles.modalContent, { paddingHorizontal: 16 }]}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={summaryScrollContentStyle}
          >
            {summaryActiveTab === 'summary' ? (
              summaryError ? (
                <View style={styles.summaryErrorBox}>
                  <Ionicons name="warning-outline" size={20} color="#f59e0b" />
                  <AppText style={styles.summaryErrorText}>{summaryError}</AppText>
                  <TouchableOpacity
                    style={styles.summaryRetryButton}
                    onPress={() => handleViewSummary()}
                  >
                    <AppText style={styles.summaryRetryButtonText}>{t('common.retry')}</AppText>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.summarySectionGroup}>
                  {/* 1. Your notes */}
                  <View style={styles.summarySectionCard}>
                    <View style={styles.summaryNotesCardHeader}>
                      <AppText style={styles.summarySectionHeading}>{t('meeting.notesSectionTitle')}</AppText>
                    </View>
                    <View style={styles.unifiedNotesBlock}>
                      <AppText style={styles.notesReadOnlyText}>
                        {summaryUserNotesForDisplay.trim() || t('meeting.noNotesAdded')}
                      </AppText>
                      {summaryTranscriptionNotesForDisplay.trim() ? (
                        <View style={styles.summaryTranscriptionBelowNotes}>
                          <TranscriptionReadOnlyBlocks transcriptionText={summaryTranscriptionNotesForDisplay} />
                        </View>
                      ) : null}
                    </View>
                  </View>

                  {/* 2. Modus' notes */}
                  {showSummaryModusNotes ? (
                    <View style={styles.summarySectionCard}>
                      <View style={styles.summaryNotesCardHeader}>
                        <AppText style={styles.summarySectionHeading}>
                          {t('meeting.modusNotesSectionTitle')}
                        </AppText>
                      </View>
                      <View style={[styles.unifiedNotesBlock, styles.unifiedNotesBlockCardTop]}>
                        <ModusAINotesSection
                          key={String(effectiveSummaryMeetingId ?? 'modus-notes')}
                          meetingScopeId={String(effectiveSummaryMeetingId ?? '')}
                          formattedAINotes={summaryModusFormattedAI || null}
                          formattedPromptNotesHistory={summaryModusPromptHistory}
                          speakerLabels={generatedSummary?.speakerLabels}
                          loadingSkeleton={showModusMarkdownSkeleton}
                          summaryCardLayout
                          enhanceSlot={
                            <TouchableOpacity
                              style={[
                                styles.summaryEnhanceNotesButton,
                                (isRegeneratingFormattedNotes ||
                                  !summaryHasNotesForEnhance ||
                                  !pastMeetingIdForSummaryFeatures) &&
                                  styles.summaryEnhanceNotesButtonDisabled,
                              ]}
                              onPress={() => {
                                if (!pastMeetingIdForSummaryFeatures) {
                                  showAppAlert(
                                    t('premium.almostThere'),
                                    t('premium.continueAndSave'),
                                    [{ text: t('common.gotIt') }],
                                    { icon: <Sparkles size={48} color="#0D9488" /> }
                                  );
                                  return;
                                }
                                setShowEnhanceNotesSheet(true);
                              }}
                              disabled={isRegeneratingFormattedNotes || !summaryHasNotesForEnhance}
                              activeOpacity={0.7}
                            >
                              {isRegeneratingFormattedNotes ? (
                                <ActivityIndicator size="small" color="#0D9488" />
                              ) : (
                                <>
                                  <Sparkles size={18} color="#0D9488" />
                                  <AppText style={styles.summaryEnhanceNotesButtonText}>{t('meeting.enhanceNotes')}</AppText>
                                </>
                              )}
                            </TouchableOpacity>
                          }
                        />
                      </View>
                    </View>
                  ) : null}

                  {/* 3. Action Items */}
                  {summaryData?.action_items?.length || isGeneratingSummary ? (
                    <View style={styles.summarySectionCard}>
                      <AppText style={styles.summarySectionHeading}>{t('meeting.actionItems')}</AppText>
                      <View style={styles.summaryBulletList}>
                        {summaryData?.action_items?.length ? (
                          summaryData.action_items.map((item: any, index: number) => {
                            const meetingId = effectiveSummaryMeetingId;
                            const completed = item.completed ?? false;
                            return (
                              <TouchableOpacity
                                key={item._id ?? item.id ?? index}
                                style={styles.summaryBulletItem}
                                onPress={() => meetingId && handleToggleActionItem(item, index)}
                                activeOpacity={meetingId ? 0.7 : 1}
                                disabled={!meetingId}
                              >
                                <View style={[styles.summaryActionCheckbox, completed && styles.summaryActionCheckboxChecked]}>
                                  {completed ? <Ionicons name="checkmark" size={14} color="#ffffff" /> : null}
                                </View>
                                <View style={styles.summaryActionContent}>
                                  <AppText style={[styles.summaryBulletText, completed && styles.summaryActionTextCompleted]}>{item.action}</AppText>
                                  {item.owner ? (
                                    <AppText style={styles.summaryActionOwner}>
                                      {t('meeting.actionOwnerPrefix')} {item.owner}
                                    </AppText>
                                  ) : null}
                                </View>
                              </TouchableOpacity>
                            );
                          })
                        ) : showActionItemsSkeleton ? (
                          <ShimmerActionItemRows rows={3} />
                        ) : null}
                      </View>
                    </View>
                  ) : null}

                  {/* 4. Overview */}
                  <View style={styles.summarySectionCard}>
                    <AppText style={styles.summarySectionHeading}>{t('meeting.overview')}</AppText>
                    {showOverviewSkeleton ? (
                      <ShimmerLines lines={4} />
                    ) : (
                      <AppText style={styles.summarySectionBody}>
                        {summaryData?.overview?.trim()
                          ? summaryData.overview
                          : t('meeting.noOverviewAvailable')}
                      </AppText>
                    )}
                  </View>

                  {/* 5. Key Points (dropdown) */}
                  {summaryData?.key_points?.length || isGeneratingSummary ? (
                    <View style={styles.summarySectionCard}>
                      <TouchableOpacity
                        style={styles.keyPointsHeader}
                        onPress={() => setSummaryKeyPointsExpanded((v) => !v)}
                        activeOpacity={0.7}
                      >
                        <AppText style={styles.summarySectionHeading}>{t('meeting.keyPoints')}</AppText>
                        <Ionicons name={summaryKeyPointsExpanded ? 'chevron-up' : 'chevron-down'} size={20} color="#9CA7B3" />
                      </TouchableOpacity>
                      {summaryKeyPointsExpanded ? (
                        <View style={styles.summaryBulletList}>
                          {summaryData?.key_points?.length ? (
                            summaryData.key_points.map((point: string, index: number) => (
                              <View key={index} style={styles.summaryBulletItem}>
                                <View style={styles.summaryBulletDot} />
                                <AppText style={styles.summaryBulletText}>{point}</AppText>
                              </View>
                            ))
                          ) : showKeyPointsSkeleton ? (
                            <ShimmerLines lines={4} />
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  ) : null}

                  {/* 6. Participants */}
                  {summaryData?.participants?.length || isGeneratingSummary ? (
                    <View style={styles.summarySectionCard}>
                      <AppText style={styles.summarySectionHeading}>{t('meeting.participants')}</AppText>
                      <View style={styles.summaryChipRow}>
                        {summaryData?.participants?.length ? (
                          summaryData.participants.map((participant: string, index: number) => (
                            <View key={index} style={styles.summaryChip}>
                              <AppText style={styles.summaryChipText}>{participant}</AppText>
                            </View>
                          ))
                        ) : showParticipantsSkeleton ? (
                          <ShimmerChipRow count={4} />
                        ) : null}
                      </View>
                    </View>
                  ) : null}

                  {/* 7. Your Images */}
                  {generatedSummary?.meetingNotesImages?.length ? (
                    <View style={styles.summarySectionCard}>
                      <AppText style={styles.summarySectionHeading}>{t('meeting.yourImageFiles')}</AppText>
                      <View style={styles.summaryImagesGrid}>
                        {generatedSummary.meetingNotesImages.map((url: string, i: number) => (
                          <Image key={i} source={{ uri: url }} style={styles.summaryImagesGridItem} />
                        ))}
                      </View>
                    </View>
                  ) : null}
                </View>
              )
            ) : summaryActiveTab === 'transcript' ? (
              <View style={styles.summaryTranscriptContainer}>
                {isGeneratingSummary &&
                !String(summaryTranscription ?? '').trim() &&
                finalTranscripts.length === 0 ? (
                  <View style={styles.summaryLoading}>
                    <ActivityIndicator size="large" color="#0D9488" />
                    <AppText style={styles.summaryLoadingText}>{t('meeting.preparingTranscript')}</AppText>
                  </View>
                ) : summaryTranscription ? (
                  summaryTranscription
                    .split('\n')
                    .map((rawLine: string) => rawLine.trim())
                    .map((line: string, index: number) => {
                      const { speaker, timestamp, text } = parseTranscriptLine(line);
                      if (!text) {
                        return null;
                      }

                      return (
                        <View key={`summary-line-${index}`} style={styles.summaryTranscriptCard}>
                          <View style={styles.summaryTranscriptHeader}>
                            <AppText style={styles.summaryTranscriptSpeaker}>
                              {speaker || t('meeting.participantFallback')}
                            </AppText>
                            {timestamp ? (
                              <AppText style={styles.summaryTranscriptTimestamp}>{timestamp}</AppText>
                            ) : null}
                          </View>
                          <AppText style={styles.summaryTranscriptText}>{text}</AppText>
                        </View>
                      );
                    })
                ) : finalTranscripts.length === 0 ? (
                  <AppText style={styles.summaryEmptyText}>{t('meeting.noTranscriptSaved')}</AppText>
                ) : (
                  finalTranscripts.map((item, index) => {
                    const isCurrent = index === currentTranscriptIndex;
                    const timestamp = item.timestamp
                      ? new Date(item.timestamp).toLocaleTimeString(localeTag, {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '';
                    const speakerLabel = speakerDisplayLabel(t, item.speaker, (item as { speakerLabel?: string }).speakerLabel);
                    return (
                      <View
                        key={`summary-transcript-${index}`}
                        style={[
                          styles.summaryTranscriptCard,
                          isCurrent && styles.summaryTranscriptCardActive,
                        ]}
                      >
                        <View style={styles.summaryTranscriptHeader}>
                          <AppText style={styles.summaryTranscriptSpeaker}>{speakerLabel}</AppText>
                          {timestamp ? (
                            <AppText style={styles.summaryTranscriptTimestamp}>{timestamp}</AppText>
                          ) : null}
                        </View>
                        <AppText
                          style={[
                            styles.summaryTranscriptText,
                            isCurrent && styles.summaryTranscriptTextActive,
                          ]}
                        >
                          {item.text}
                        </AppText>
                      </View>
                    );
                  })
                )}
              </View>
            ) : summaryActiveTab === 'afk' ? (
              <View style={styles.summarySectionGroup}>
                <View style={styles.summarySectionCard}>
                  <AppText style={styles.summarySectionHeading}>{t('meeting.afkCatchUpHeading')}</AppText>
                  {summaryAfkDisplay.sessions.length > 0 ? (
                    <AppText style={styles.summarySectionBody}>
                      {(() => {
                        const s = summaryAfkDisplay.sessions[summaryAfkDisplay.sessions.length - 1];
                        const start = s.startedAt
                          ? new Date(s.startedAt).toLocaleString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '';
                        const end = s.endedAt
                          ? new Date(s.endedAt).toLocaleString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '…';
                        const c =
                          s.entryCount != null && !Number.isNaN(Number(s.entryCount))
                            ? String(s.entryCount)
                            : String(summaryAfkDisplay.entries.length);
                        const snippetLabel =
                          Number(c) === 1
                            ? t('meeting.afkSnippetSingular')
                            : t('meeting.afkSnippetPlural');
                        return t('meeting.afkAwayMeta', {
                          start,
                          end,
                          count: c,
                          snippetLabel,
                        });
                      })()}
                    </AppText>
                  ) : null}
                  <AppText style={styles.summarySectionBody}>
                    {summaryAfkDisplay.what?.overview || t('meeting.afkNoOverviewAway')}
                  </AppText>
                  {summaryAfkDisplay.what?.key_points && summaryAfkDisplay.what.key_points.length > 0 ? (
                    <View style={styles.summaryBulletList}>
                      {summaryAfkDisplay.what.key_points.map((point: string, index: number) => (
                        <View key={index} style={styles.summaryBulletItem}>
                          <View style={styles.summaryBulletDot} />
                          <AppText style={styles.summaryBulletText}>{point}</AppText>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
                <View style={styles.summarySectionCard}>
                  <AppText style={styles.summarySectionHeading}>{t('meeting.afkWhileAwayHeading')}</AppText>
                  {summaryAfkDisplay.entries.length === 0 ? (
                    <AppText style={styles.summaryEmptyText}>{t('meeting.afkNoTranscriptLines')}</AppText>
                  ) : (
                    summaryAfkDisplay.entries.map((e, i) => (
                      <View key={`summary-afk-${e.timestamp}-${i}`} style={styles.summaryTranscriptCard}>
                        <View style={styles.summaryTranscriptHeader}>
                          <AppText style={styles.summaryTranscriptSpeaker}>
                            {e.speaker === 0
                              ? t('meeting.speakerYou')
                              : e.speaker != null
                                ? t('meeting.speakerNumber', { n: e.speaker })
                                : t('meeting.participantFallback')}
                          </AppText>
                          <AppText style={styles.summaryTranscriptTimestamp}>
                            {e.timestamp
                              ? new Date(e.timestamp).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : ''}
                          </AppText>
                        </View>
                        <AppText style={styles.summaryTranscriptText}>{e.text}</AppText>
                      </View>
                    ))
                  )}
                </View>
              </View>
            ) : summaryActiveTab === 'suggestions' ? (
              isGeneratingSummary && summarySuggestions.length === 0 ? (
                <View style={{ gap: 14 }}>
                  {[0, 1, 2].map((i) => (
                    <View key={i} style={styles.summarySuggestionCard}>
                      <ShimmerLines lines={3} gap={8} />
                    </View>
                  ))}
                </View>
              ) : summarySuggestions.length === 0 ? (
                <AppText style={styles.summaryEmptyText}>{t('suggestions.noSuggestionsYet')}</AppText>
              ) : (
                summarySuggestions.map((suggestion: any, index: number) => (
                  <View key={index} style={styles.summarySuggestionCard}>
                    <AppText style={styles.summarySuggestionTitle}>{suggestion.title}</AppText>
                    <AppText style={styles.summarySuggestionDescription}>{suggestion.summary}</AppText>
                    {suggestion.priority ? (
                      <AppText style={styles.summarySuggestionMeta}>
                        {t('meeting.priorityPrefix')} {suggestion.priority}
                      </AppText>
                    ) : null}
                  </View>
                ))
              )
            ) : summaryActiveTab === 'factChecks' ? (
              isGeneratingSummary && summaryFactChecks.length === 0 ? (
                <View style={{ gap: 14 }}>
                  {[0, 1, 2].map((i) => (
                    <View key={i} style={styles.summaryFactCard}>
                      <ShimmerLines lines={4} gap={8} />
                    </View>
                  ))}
                </View>
              ) : summaryFactChecks.length === 0 ? (
                <AppText style={styles.summaryEmptyText}>{t('factCheck.noFactChecksSaved')}</AppText>
              ) : (
                summaryFactChecks.map((item: any, index: number) => (
                  <View key={index} style={styles.summaryFactCard}>
                    <AppText style={styles.summaryFactStatement}>
                      {withLiteralQuotes(item.statement)}
                    </AppText>
                    <AppText style={styles.summaryFactVerdict}>
                      {t('factCheck.verdict')} {item.verdict}
                    </AppText>
                    <AppText style={styles.summaryFactExplanation}>{item.explanation}</AppText>
                    {item.confidence ? (
                      <AppText style={styles.summaryFactConfidence}>
                        {t('factCheck.confidence')} {item.confidence}
                      </AppText>
                    ) : null}
                  </View>
                ))
              )
            ) : (
              isGeneratingSummary && summaryExplanations.length === 0 ? (
                <View style={{ gap: 14 }}>
                  {[0, 1, 2].map((i) => (
                    <View key={i} style={styles.summaryExplainCard}>
                      <ShimmerLines lines={5} gap={8} />
                    </View>
                  ))}
                </View>
              ) : summaryExplanations.length === 0 ? (
                <AppText style={styles.summaryEmptyText}>{t('explain.noExplanationsSaved')}</AppText>
              ) : (
                summaryExplanations.map((item: any, index: number) => {
                  const { main, takeaways } = splitPersistedExplanationMainAndTakeaways(
                    String(item.explanation ?? '')
                  );
                  return (
                    <View key={index} style={styles.summaryExplainCard}>
                      <AppText style={styles.summaryExplainTopic}>{withLiteralQuotes(item.topic)}</AppText>
                      <AppText style={styles.summaryExplainText}>{main}</AppText>
                      {item.context_relevance ? (
                        <View style={styles.summaryExplainRelevanceBlock}>
                          <AppText style={styles.summaryExplainRelevanceTitle}>
                            {t('meeting.contextRelevancePrefix').replace(/:\s*$/, '').trim()}
                          </AppText>
                          <AppText style={styles.summaryExplainRelevance}>{item.context_relevance}</AppText>
                        </View>
                      ) : null}
                      {takeaways ? (
                        <View style={styles.summaryExplainTakeawaysBlock}>
                          <AppText style={styles.summaryExplainTakeawaysHeading}>{t('explain.keyTakeaways')}</AppText>
                          {splitPersistedTakeawayLines(takeaways).map((line, ti) => {
                            const { body } = takeawayLineTitleAndBody(line, ti + 1);
                            return (
                              <View key={ti} style={styles.summaryExplainTakeawayItem}>
                                <AppText style={styles.summaryExplainTakeawayBullet}>{'\u2022'}</AppText>
                                <AppText style={styles.summaryExplainTakeawayLineText}>{body}</AppText>
                              </View>
                            );
                          })}
                        </View>
                      ) : null}
                    </View>
                  );
                })
              )
            )}
          </ScrollView>
            {hasPremiumAccess ? (
              <AskAIPanel
                meetingId={effectiveSummaryMeetingId ?? undefined}
                bottomInset={0}
                showBackdrop
                hasTranscript={Boolean(
                  summaryTranscription.trim() || summaryTranscriptionNotesForDisplay.trim()
                )}
              />
            ) : (
              <TouchableOpacity
                style={styles.summaryAskAiLocked}
                onPress={() => setShowPremiumModal(true)}
                activeOpacity={0.85}
              >
                <Ionicons name="ribbon" size={18} color="#fbbf24" />
                <AppText style={styles.summaryAskAiLockedText}>{t('meeting.askAiPremium')}</AppText>
                <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.4)" />
              </TouchableOpacity>
            )}
            </>
          )}
          <EnhanceNotesPromptSheet
            visible={showEnhanceNotesSheet}
            presentation="overlay"
            onClose={() => setShowEnhanceNotesSheet(false)}
            onConfirm={(prompt) => {
              void handleEnhanceNotesPromptConfirm(prompt);
            }}
            confirmLabel={t('common.continue')}
            title={t('meeting.enhanceNotesPromptTitle')}
          />
          <ShareMeetingSheet
            visible={showSummaryShareSheet}
            onClose={() => setShowSummaryShareSheet(false)}
            userEmail={user?.email}
            onShare={handleSummaryShareSubmit}
            presentation="overlay"
          />
        </View>
        </View>
        </GestureHandlerRootView>
      </Modal>

      <Modal
        visible={showAfkCatchupModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAfkCatchupModal(false)}
      >
        <View style={styles.afkCatchupOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFillObject}
            activeOpacity={1}
            onPress={() => setShowAfkCatchupModal(false)}
          />
          <View
            style={[
              styles.afkCatchupCard,
              { maxHeight: Dimensions.get('window').height * 0.78 },
            ]}
          >
            <View style={styles.afkCatchupHeader}>
              <Ionicons name="cafe" size={22} color="#0D9488" />
              <AppText style={styles.afkCatchupTitle}>{t('meeting.afkCatchupModalTitle')}</AppText>
              <TouchableOpacity
                onPress={() => setShowAfkCatchupModal(false)}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              >
                <Ionicons name="close" size={22} color="#9CA7B3" />
              </TouchableOpacity>
            </View>
            {afkCatchupModalData?.window ? (
              <AppText style={styles.afkCatchupMeta}>
                {afkCatchupModalData.window.startedAt
                  ? `${new Date(afkCatchupModalData.window.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – ${afkCatchupModalData.window.endedAt ? new Date(afkCatchupModalData.window.endedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '…'}`
                  : ''}
              </AppText>
            ) : null}
            <AppText style={styles.afkCatchupOverview}>
              {afkCatchupModalData?.whatDidIMiss?.overview || t('meeting.afkCatchupOverviewFallback')}
            </AppText>
            {afkCatchupModalData?.whatDidIMiss?.key_points &&
            afkCatchupModalData.whatDidIMiss.key_points.length > 0 ? (
              <View style={styles.afkCatchupPoints}>
                {afkCatchupModalData.whatDidIMiss.key_points.map((p: string, i: number) => (
                  <AppText key={i} style={styles.afkCatchupPointLine}>
                    • {p}
                  </AppText>
                ))}
              </View>
            ) : null}
            <ScrollView
              style={styles.afkCatchupScroll}
              nestedScrollEnabled
              showsVerticalScrollIndicator={false}
            >
              {(afkCatchupModalData?.entries ?? []).map((e, i) => (
                <View key={`afk-pop-${e.timestamp}-${i}`} style={styles.afkCatchupLine}>
                  <AppText style={styles.afkCatchupLineMeta}>
                    {e.speaker === 0
                      ? t('meeting.speakerYou')
                      : e.speaker != null
                        ? t('meeting.speakerNumber', { n: e.speaker })
                        : '—'}{' '}
                    {e.timestamp
                      ? new Date(e.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : ''}
                  </AppText>
                  <AppText style={styles.afkCatchupLineText}>{e.text}</AppText>
                </View>
              ))}
            </ScrollView>
            <TouchableOpacity
              style={styles.afkCatchupDismiss}
              onPress={() => setShowAfkCatchupModal(false)}
            >
              <AppText style={styles.afkCatchupDismissText}>{t('common.gotIt')}</AppText>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Meeting End Modal */}
      <Modal
        visible={showMeetingEndModal}
        transparent={true}
        animationType="slide"
        onRequestClose={dismissMeetingEndModal}
      >
        <TouchableOpacity 
          style={styles.meetingEndModalOverlay}
          activeOpacity={1}
          onPress={dismissMeetingEndModal}
        >
          <TouchableOpacity 
            style={styles.meetingEndModalContainer}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.meetingEndModalContent}>
              <View style={styles.meetingEndModalHeaderActions}>
                  <TouchableOpacity
                    onPress={dismissMeetingEndModal}
                    style={styles.backButton}
                  >
                    <Ionicons name="close" size={28} color="#fff" />
                  </TouchableOpacity>
                </View>
              {meetingEndMode === 'actions' ? (
                <>
                  {/* Title y subtitle */}
                  <AppText style={styles.meetingEndModalTitle}>{t('alerts.saveMeetingQuestion')}</AppText>
                  <AppText style={styles.meetingEndModalSubtitle}>
                    {t('alerts.saveMeetingSubtitle')}
                  </AppText>

                  {/* Main action buttons */}
                  <View style={styles.meetingEndButtons}>
                    <TouchableOpacity
                      style={styles.meetingEndDeleteButton}
                      onPress={handleDiscardMeeting}
                    >
                      <AppText style={styles.meetingEndDeleteButtonText}>{t('common.delete')}</AppText>
                    </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.meetingEndSaveButton}
                    onPress={() => handleChooseSummary('save')}
                  >
                    <AppText style={styles.meetingEndSaveButtonText}>{t('alerts.saveAndContinue')}</AppText>
                  </TouchableOpacity>
                </View>

                  {/* Email option */}
                  <TouchableOpacity
                    style={styles.meetingEndEmailButton}
                    onPress={() => handleChooseSummary('email')}
                  >
                    <Ionicons name="mail-outline" size={20} color="#D7E9ED" />
                    <AppText style={styles.meetingEndEmailButtonText}>{t('alerts.emailSummary')}</AppText>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <AppText style={styles.meetingEndModalTitle}>{t('alerts.deleteMeetingAndTranscript')}</AppText>
                  <AppText style={styles.meetingEndModalSubtitle}>
                    {t('alerts.deleteMeetingPermanentBody')}
                  </AppText>
                  <View style={styles.meetingEndWarningBox}>
                    <Ionicons name="alert-circle-outline" size={20} color="#eab308" />
                    <AppText style={styles.meetingEndWarningText}>
                      {t('alerts.deleteMeetingConsiderSummary')}
                    </AppText>
                  </View>
                  <View style={styles.meetingEndButtons}>
                    <TouchableOpacity
                      style={[styles.meetingEndConfirmButton, styles.meetingEndConfirmButtonSecondary]}
                      onPress={handleCancelDiscard}
                    >
                      <AppText style={styles.meetingEndConfirmButtonSecondaryText}>{t('common.cancel')}</AppText>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.meetingEndConfirmButton, styles.meetingEndConfirmButtonPrimary]}
                      onPress={handleConfirmDiscardMeeting}
                    >
                      <AppText style={styles.meetingEndConfirmButtonPrimaryText}>{t('alerts.deleteForever')}</AppText>
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Optional meeting title (desktop parity) before generating summary */}
      <Modal
        visible={showMeetingPreferredTitleSheet}
        transparent={true}
        animationType="slide"
        onRequestClose={dismissMeetingPreferredTitleSheet}
      >
        <TouchableOpacity
          style={styles.meetingEndModalOverlay}
          activeOpacity={1}
          onPress={dismissMeetingPreferredTitleSheet}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.meetingPreferredTitleKeyboardView}
            keyboardVerticalOffset={Platform.OS === 'ios' ? insets.bottom + 8 : 0}
          >
            <TouchableOpacity
              style={styles.meetingEndModalContainer}
              activeOpacity={1}
              onPress={(e) => e.stopPropagation()}
            >
              <View
                style={[
                  styles.meetingEndModalContent,
                  { paddingBottom: Math.max(insets.bottom, 20) + 8 },
                ]}
              >
                <View style={styles.meetingEndModalHeaderActions}>
                  <TouchableOpacity
                    onPress={dismissMeetingPreferredTitleSheet}
                    style={styles.backButton}
                    accessibilityRole="button"
                    accessibilityLabel="Close"
                  >
                    <Ionicons name="close" size={28} color="#fff" />
                  </TouchableOpacity>
                </View>
                <AppText style={styles.meetingEndModalTitle}>Meeting title</AppText>
                <AppText style={styles.meetingPreferredTitleDescription}>
                  Choose a name for this session, or leave blank — a title will be generated automatically when you save.
                </AppText>
                <AppTextInput
                  value={meetingPreferredTitleDraft}
                  onChangeText={setMeetingPreferredTitleDraft}
                  placeholder="Optional"
                  placeholderTextColor="rgba(255,255,255,0.38)"
                  style={styles.meetingPreferredTitleInput}
                  autoCorrect={false}
                  autoCapitalize="sentences"
                  returnKeyType="done"
                />
                <TouchableOpacity
                  style={styles.meetingPreferredTitlePrimaryButton}
                  onPress={handleConfirmMeetingPreferredTitleSummary}
                  activeOpacity={0.88}
                  accessibilityRole="button"
                  accessibilityLabel="Save as and view summary"
                >
                  <Ionicons name="document-text-outline" size={24} color="#FFFFFF" />
                  <View style={styles.meetingPreferredTitleButtonTextBlock}>
                    <AppText style={styles.meetingPreferredTitlePrimaryLabel}>Save as & View Summary</AppText>
                    <AppText style={styles.meetingPreferredTitlePrimaryHint}>
                      See actions, decisions, and insights
                    </AppText>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.meetingPreferredTitleSecondaryButton}
                  onPress={handleMeetingPreferredTitleBack}
                  activeOpacity={0.88}
                  accessibilityRole="button"
                  accessibilityLabel="Back to end meeting options"
                >
                  <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
                  <View style={styles.meetingPreferredTitleButtonTextBlock}>
                    <AppText style={styles.meetingPreferredTitleSecondaryLabel}>Back</AppText>
                    <AppText style={styles.meetingPreferredTitleSecondaryHint}>
                      Change end-meeting choice
                    </AppText>
                  </View>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          </KeyboardAvoidingView>
        </TouchableOpacity>
      </Modal>

      {/* Context Selection Screen */}
      {showContextScreen && (
        <View 
          style={styles.contextScreen}>
          {/* Header + list first; ContextEditorSheet last so the bottom sheet paints above them */}
          {/* Header */}
          <View style={styles.contextScreenHeader}>
            <TouchableOpacity
              style={styles.contextBackButton}
              onPress={() => {
                setShowContextScreen(false);
                handleCancelEditContext();
              }}
            >
              <Ionicons name="chevron-back" size={24} color="#ffffff" />
            </TouchableOpacity>
            <AppText style={styles.contextScreenTitle}>{t('context.selectMeetingContext')}</AppText>
            <View style={styles.headerSpacer} />
          </View>
          
          {/* Context Options */}
          <ScrollView
            style={styles.contextScreenList}
            contentContainerStyle={styles.contextScreenListContent}
            showsVerticalScrollIndicator={false}
            
          >
            {!editingContext && (
              <View 
              ref={contextSectionRef}
              style={[styles.currentContextCard, styles.createContextCard]}>
                <View style={styles.currentContextHeader}>
                  <View style={styles.currentContextHeaderLeft}>
                    <Ionicons name="create-outline" size={18} color="#ffffff" />
                    <AppText style={styles.currentContextTitle}>{t('context.createContext')}</AppText>
                  </View>
                </View>
                <AppText style={styles.createContextDescription}>
                  {t('context.pickerIntroBody')}
                </AppText>
                {!isCreatingContext ? (
                  <TouchableOpacity
                    style={styles.contextCreateButton}
                    onPress={() => {
                      resetNewContextForm();
                      setIsCreatingContext(true);
                    }}
                  >
                    <Ionicons name="add-circle-outline" size={20} color="#ffffff" />
                    <AppText style={styles.contextCreateButtonText}>{t('context.addNewContext')}</AppText>
                  </TouchableOpacity>
                ) : null}
              </View>
            )}
            {!editingContext && (
              <View style={styles.currentContextCard}>
                <View style={styles.currentContextHeader}>
                  <View style={styles.currentContextHeaderLeft}>
                    <Ionicons name="time-outline" size={18} color="#ffffff" />
                    <AppText style={styles.currentContextTitle}>{t('context.yourContext')}</AppText>
                  </View>
                </View>
                {userContextOptions.length > 0 ? (
                  <View style={styles.contextItemsContainer}>
                    {userContextOptions.map(option => (
                      <View
                        key={option.value}
                        style={[
                          styles.contextScreenOption,
                          selectedContextId === option.value && styles.contextScreenOptionSelected
                        ]}
                      >
                        <TouchableOpacity
                          style={styles.contextOptionMain}
                          activeOpacity={0.9}
                          onPress={() => {
                            setSelectedContextId(option.value);
                            setShowContextScreen(false);
                          }}
                        >
                          <View style={styles.contextOptionContent}>
                            <AppText style={[
                              styles.contextScreenOptionText,
                              selectedContextId === option.value && styles.contextScreenOptionTextSelected
                            ]}>
                              {option.label}
                            </AppText>
                            {option.relativeTime ? (
                              <AppText style={[
                                styles.contextScreenOptionDate,
                                selectedContextId === option.value && styles.contextScreenOptionDateSelected
                              ]}>
                                {option.relativeTime}
                              </AppText>
                            ) : null}
                          </View>
                          {selectedContextId === option.value ? (
                            <Ionicons name="checkmark" size={20} color="#22c55e" />
                          ) : null}
                        </TouchableOpacity>
                        <Pressable
                          style={styles.contextOptionEditButton}
                          onPress={(event) => {
                            event.stopPropagation();
                            handleStartEditContext(option.value);
                          }}
                        >
                          <Ionicons name="create-outline" size={18} color="#E5E7EB" />
                        </Pressable>
                      </View>
                    ))}
                  </View>
                ) : (
                  <AppText style={styles.emptyContextText}>
                    {t('context.emptyContextsHome')}
                  </AppText>
                )}
              </View>
            )}

          </ScrollView>
          {/* Sheet outside flex column: ScrollView flex:1 was starving the BottomSheet of height (0px). */}
          <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
            <ContextEditorSheet
              visible={isCreatingContext || !!editingContext}
              mode={editingContext ? 'edit' : 'create'}
              editTimestamp={editingContext ? formatRelativeTime(editingContext.createdAt) : undefined}
              editOriginalName={editingContext?.name}
              name={newContextName}
              description={newContextDescription}
              textContent={newContextText}
              onChangeName={setNewContextName}
              onChangeDescription={setNewContextDescription}
              onChangeTextContent={setNewContextText}
              onClose={editingContext ? handleCancelEditContext : handleCancelCreateContext}
              onSubmit={editingContext ? handleSaveEditedContext : handleCreateContext}
              isSubmitting={isSubmittingContext}
            />
          </View>
        </View>
      )}

      <PremiumGateBottomSheet
        visible={showPremiumModal}
        onRequestClose={() => setShowPremiumModal(false)}
        billingUi={premiumBillingUi}
        promoCodeInput={promoCodeInput}
        setPromoCodeInput={setPromoCodeInput}
        promoSubmitting={promoSubmitting}
        isStartingTrial={isStartingTrial}
        isGeneratingSubLink={isGeneratingSubLink}
        onApplyPromo={handleApplyPromoFromModal}
        onStartTrial={handleStartFreeTrialFromModal}
        onOpenCheckout={handleOpenSubscriptionPortal}
      />

      {/* Personality Profile Prompt Modal */}
      <Modal
        visible={showPersonalityPrompt}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowPersonalityPrompt(false)}
      >
        <View style={styles.personalityPromptOverlay}>
          <View style={styles.personalityPromptContainer}>
            <View style={styles.personalityPromptContent}>
              <View style={styles.personalityPromptIconContainer}>
                <Ionicons name="sparkles" size={48} color="#0D9488" />
              </View>
              
              <AppText style={styles.personalityPromptTitle}>
                {t('personality.homePromptTitle')}
              </AppText>
              
              <AppText style={styles.personalityPromptDescription}>
                {t('personality.homePromptDescription')}
              </AppText>
              
              <AppText style={styles.personalityPromptNote}>
                {t('personality.homePromptNote')}
              </AppText>
              
              <View style={styles.personalityPromptButtons}>
                <TouchableOpacity
                  style={styles.personalityPromptButtonPrimary}
                  onPress={() => {
                    setShowPersonalityPrompt(false);
                    router.push('/settings/personality-assessment');
                  }}
                >
                  <AppText style={styles.personalityPromptButtonPrimaryText}>{t('personality.takeAssessment')}</AppText>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.personalityPromptButtonSecondary}
                  onPress={() => setShowPersonalityPrompt(false)}
                >
                  <AppText style={styles.personalityPromptButtonSecondaryText}>{t('personality.skipForNow')}</AppText>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Profile Summary Modal */}
      <ProfileSummaryModal
        visible={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        />  
    </LinearGradient>   
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  mainScrollView: {
    flex: 1,
  },
  mainScrollContent: {
    flexGrow: 1,
    paddingBottom: Platform.OS === 'ios' ? 120 : 140, // Account for tab bar height
  },
  // Landing Page Styles
  landingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingBottom: 80,
  },
  landingHeader: {
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 48,
    marginTop: 40,
  },
  landingLogo: {
    width: 240,
    height: 240,
    marginBottom: -40,
  },
  landingTitle: {
    fontSize: 32,
    fontWeight: '700',
    color: '#ffffff',
    marginBottom: 8,
    letterSpacing: -0.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  landingSubtitle: {
    fontSize: 16,
    color: '#9CA3AF',
    textAlign: 'center',
    lineHeight: 22,
  },
  landingActions: {
    width: '100%',
    gap: 12,
  },
  landingPrimaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0D9488',
    borderRadius: 20,
    paddingVertical: 18,
    paddingHorizontal: 20,
    gap: 16,
    shadowColor: '#0D9488',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  landingButtonDisabled: {
    opacity: 0.5,
  },
  landingButtonIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  landingButtonTextContainer: {
    flex: 1,
  },
  landingPrimaryButtonText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0A0A0A',
    marginBottom: 2,
  },
  landingButtonSubtext: {
    fontSize: 13,
    color: 'rgba(0, 0, 0, 0.6)',
  },
  landingSecondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 20,
    gap: 16,
  },
  landingSecondaryButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 2,
  },
  landingSecondarySubtext: {
    fontSize: 13,
    color: '#6b7280',
  },
  landingContextActiveButton: {
    backgroundColor: 'rgba(123, 196, 127, 0.1)',
    borderColor: 'rgba(123, 196, 127, 0.3)',
  },
  landingContextActiveIcon: {
    backgroundColor: 'rgba(123, 196, 127, 0.15)',
  },
  landingContextActiveText: {
    color: '#0D9488',
  },
  landingContextIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 32,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: 'rgba(123, 196, 127, 0.1)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(123, 196, 127, 0.2)',
  },
  landingContextText: {
    fontSize: 14,
    color: '#0D9488',
    fontWeight: '500',
  },
  landingConnectionWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 24,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.2)',
  },
  landingConnectionText: {
    fontSize: 14,
    color: '#f59e0b',
    fontWeight: '500',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  headerWithBanner: {
    paddingTop: 16, // Reduce padding when banner is shown (banner handles its own safe area)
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
  },
  headerControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  startListeningHeaderButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 10,
    gap: 10,
    backgroundColor: '#0D9488',
    borderRadius: 24,
  },
  startListeningHeaderButtonDisabled: {
    backgroundColor: '#3A3A3A',
    opacity: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  startListeningHeaderButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  meetingActionButtonsContainer: {
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 24,
    gap: 12,
  },
  viewMeetingButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    backgroundColor: '#83FFF9',
    borderRadius: 12,
  },
  viewMeetingButtonText: {
    color: '#0A0A0A',
    fontSize: 16,
    fontWeight: '600',
  },
  meetingControlButtons: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 20,
  },
  viewMeetingIconButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#83FFF9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.2)',
  },
  homePauseIconButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeStopIconButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeStopButtonInner: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resumeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    backgroundColor: '#83FFF9',
    borderRadius: 12,
  },
  resumeButtonText: {
    color: '#0A0A0A',
    fontSize: 15,
    fontWeight: '600',
  },
  homePauseButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    backgroundColor: '#CED13B',
    borderRadius: 12,
  },
  homePauseButtonText: {
    color: '#0A0A0A',
    fontSize: 15,
    fontWeight: '600',
  },
  stopButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    backgroundColor: '#EF4444',
    borderRadius: 12,
  },
  stopButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  iconButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 13,
    gap: 8,
    width: 44,
    height: 44,
    backgroundColor: 'rgba(123, 196, 127, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.2)',
    borderRadius: 48,
  },
  playButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 44,
    height: 44,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.2)',
    borderRadius: 48,
  },
  iconButtonDisabled: {
    backgroundColor: '#1a1a1a',
    opacity: 0.5,
  },
  startButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 13,
    gap: 8,
    width: 88,
    height: 44,
    backgroundColor: 'rgba(123, 196, 127, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.2)',
    borderRadius: 48,
  },
  startButtonDisabled: {
    backgroundColor: '#1a1a1a',
    opacity: 0.5,
  },
  startButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  meetingTimerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  meetingTimerText: {
    fontSize: 14,
    fontWeight: '600',
    color: 'rgba(229, 231, 235, 0.92)',
    letterSpacing: 0.4,
  },
  endButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: 44,
    height: 44,
    backgroundColor: '#ef4444',
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.2)',
    borderRadius: 48,
  },
  endButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#10b981', // Green
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: '#57d6d2', // Cyan
    marginBottom: 4,
  },
  userInfo: {
    fontSize: 14,
    color: '#57d6d2', // Cyan
    fontWeight: '500',
    marginBottom: 4,
  },
  logoutButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  loadingText: {
    color: '#fff',
    fontSize: 16,
    marginTop: 16,
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: '#4892a7', // Azure
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 16,
  },
  retryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  statusCircle: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  statusText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
  },
  activeSessionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
  },
  activeSessionTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '600',
  },
  activeSessionHeaderButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  headerIconButton: {
    padding: 8,
  },
  sessionDetailsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  sessionDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sessionDetailText: {
    color: '#BBBBBB',
    fontSize: 12,
    fontWeight: '400',
  },
  transcriptItemWithTimestamp: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 16,
    paddingHorizontal: 0,
    width: '100%',
  },
  timestampButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    minWidth: 50,
    alignItems: 'center',
  },
  timestampText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '500',
  },
  transcriptTextContainer: {
    flex: 1,
    paddingRight: 16,
  },
  transcriptText: {
    color: '#FFFFFF',
    fontSize: 16,
    lineHeight: 24,
  },
  listeningText: {
    color: '#9CA7B3',
    fontStyle: 'italic',
  },
  headerLogo: {
    width: 120,
    height: 40,
  },
  loadingIndicator: {
    marginLeft: 8,
  },
  errorContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderColor: 'rgba(239, 68, 68, 0.3)',
    borderWidth: 1,
    margin: 16,
    padding: 12,
    borderRadius: 8,
  },
  errorText: {
    color: '#fca5a5',
    fontSize: 14,
    flex: 1,
  },
  successContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(87, 214, 210, 0.2)', // Cyan with transparency
    borderColor: 'rgba(87, 214, 210, 0.5)',
    borderWidth: 1,
    margin: 16,
    padding: 12,
    borderRadius: 8,
  },
  successText: {
    color: '#57d6d2', // Cyan
    fontSize: 14,
    flex: 1,
    fontWeight: '500',
  },
  listenButtonDisabled: {
    backgroundColor: '#6b7280',
    opacity: 0.6,
  },
  section: {
    marginTop: 12,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  contextScroll: {
    marginTop: 8,
    marginHorizontal: 16,
  },
  contextOption: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#1a1a1a', // Dark gray for contrast on black
    marginRight: 8,
  },
  contextOptionSelected: {
    backgroundColor: '#4892a7', // Azure
  },
  contextOptionText: {
    fontSize: 14,
    color: '#d1d5db',
    fontWeight: '500',
  },
  contextOptionTextSelected: {
    color: '#fff',
  },
  contextRow: {
    flexDirection: 'row',
    marginTop: 8,
    marginBottom: 8,
    paddingHorizontal: 16,
  },
  contextButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 10,
    gap: 8,
    width: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 30,
  },
  contextButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  selectedContextText: {
    fontSize: 14,
    color: '#ffffff',
    marginTop: 4,
  },
  dropdownArrow: {
    marginLeft: 8,
  },
  dropdownContent: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#374151',
  },
  statusSection: {
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  connectButton: {
    marginLeft: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#4892a7', // Azure
  },
  connectButtonText: {
    fontSize: 14,
    color: '#fff',
    fontWeight: '500',
  },
  listenButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#1a1a1a', // Dark gray for contrast on black
  },
  listenButtonActive: {
    backgroundColor: '#dc2626',
  },
  listenButtonText: {
    marginLeft: 8,
    fontSize: 16,
    fontWeight: '500',
    color: '#d1d5db',
  },
  disabledText: {
    color: '#6b7280',
  },
  listeningControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  // Tab styles
  tabContainer: {
    marginHorizontal: 20,
    marginTop: 20,
    marginBottom: 20,
  },
  tabRow: {
    flexDirection: 'row',
    gap: 4,
  },
  tabScroll: {
    marginTop: 4,
    marginBottom: 6,
    paddingHorizontal: 16,
    flexGrow: 0,
    flexShrink: 0,
  },
  tabScrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    columnGap: 10,
    paddingVertical: 6,
  },
  tabButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 16,
    minWidth: 94,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 22,
  },
  tabButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  crownIcon: {
    marginLeft: 4,
  },
  activeTabButton: {
    borderBottomWidth: 2,
    borderBottomColor: 'rgba(93, 142, 241, 0.85)',
  },
  tabText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#FFFFFF',
    textAlign: 'center',
    lineHeight: 16,
  },
  activeTabText: {
    color: '#5FA6B8',
    fontWeight: '700',
  },
  controlsSection: {
    alignItems: 'center',
  },
  tabContent: {
    flex: 1,
    paddingBottom: 180, // Space for bottom controls
  },
  suggestionsContainer: {
    flex: 1,
  },
  currentSuggestionSection: {
    flex: 1,
  },
  currentSuggestionScrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 40,
  },
  currentSuggestionCard: {
    flex: 1,
    justifyContent: 'center',
  },
  currentSuggestionCardInner: {
    marginBottom: 16,
  },
  suggestionsList: {
    flex: 1,
  },
  suggestionsListContainer: {
    paddingBottom: 20,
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
  latestSuggestion: {
    borderColor: '#0D9488', // Green
    borderWidth: 2,
    backgroundColor: '#2a2a28',
  },
  newBadge: {
    color: '#0D9488', // Green
    fontWeight: 'bold',
    fontSize: 10,
    marginLeft: 4,
  },
  loadingNewSuggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    backgroundColor: '#323230', // Dark Gray
    borderRadius: 8,
    marginTop: 8,
  },
  loadingNewText: {
    color: '#9ca3af',
    fontSize: 14,
    marginLeft: 8,
  },
  factCheckContainer: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 0,
  },
  factCheckContainerContent: {
    flex: 1,
    paddingTop: 8,
  },
  explainContainer: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 0,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
    gap: 4,
  },
  
  transcriptSection: {
    flex: 1,
    marginTop: 0,
    marginBottom: 8,
  },
  queueSection: {
    paddingTop: 20,
    paddingBottom: 30,
    paddingLeft: 10,
    paddingRight: 10
  },
  transcriptContainer: {},
  transcriptDivider: {
    height: 1,
    marginHorizontal: 20,
    marginTop: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  transcriptScroll: {
    flex: 1,
    marginHorizontal: 0,
    marginTop: 0,
    marginBottom: 8,
  },
  queueContainer: {
    
  },
  emptyTranscriptContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 400,
  },
  emptyTranscript: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 80,
    paddingHorizontal: 40,
  },
  emptyQueue: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 18,
    color: '#D2D2D2',
    marginTop: 0,
    fontWeight: '500',
    textAlign: 'center',
  },
  emptySubtext: {
    fontSize: 14,
    color: '#D2D2D2',
    marginTop: 8,
    textAlign: 'center',
  },
  transcriptContent: {
    flex: 1,
  },
  transcriptContentContainer: {
    flexGrow: 1,
    paddingTop: 8,
    paddingBottom: 24,
    paddingHorizontal: 16,
    alignItems: 'flex-start',
  },
  transcriptContentContainerEmpty: {
    flexGrow: 1,
    paddingVertical: 8,
    paddingHorizontal: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  transcriptItem: {
    marginBottom: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#374151',
  },
  transcriptTime: {
    fontSize: 12,
    color: '#9ca3af',
  },
  // Spotify-style transcript styles (clean lyrics style)
  spotifyTranscriptItem: {
    marginBottom: 16,
    alignItems: 'flex-start',
  },
  spotifyTranscriptText: {
    fontSize: 19,
    lineHeight: 27,
    color: '#ffffff',
    fontWeight: '400',
    textAlign: 'left',
    marginBottom: 8,
  },
  currentTranscriptText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#ffffff',
  },
  queueCard: {
    backgroundColor: '#374151',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#4b5563',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
    maxHeight: 200, // Limit card height
  },
  stackedCards: {
    position: 'relative',
    maxHeight: 400, // Max height constraint
    marginTop: 20, // Space between title and cards
  },
  cardHint: {
    position: 'absolute',
    top: -14, // Just slightly behind, like stacked papers
    left: 4,
    right: 4,
    height: 20, // Smaller height, just enough to show it's there
    backgroundColor: '#6b7280',
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    opacity: 0.9,
    zIndex: 0,
    borderWidth: 1,
    borderColor: '#9ca3af',
  },
  suggestionLoading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  foregroundCard: {
    position: 'relative',
    zIndex: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
  },
  cardWithHint: {
    // No margin - cards should be touching like stacked papers
  },
  cardCount: {
    fontSize: 12,
    color: '#9ca3af',
    fontWeight: 'normal',
  },
  priorityHigh: {
    borderLeftWidth: 4,
    borderLeftColor: '#ef4444',
  },
  priorityMedium: {
    borderLeftWidth: 4,
    borderLeftColor: '#f59e0b',
  },
  priorityLow: {
    borderLeftWidth: 4,
    borderLeftColor: '#10b981',
  },
  priorityUrgent: {
    borderLeftWidth: 4,
    borderLeftColor: '#dc2626',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  cardTypeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardType: {
    marginLeft: 6,
    fontSize: 12,
    color: '#9ca3af',
    textTransform: 'capitalize',
  },
  cardPriority: {
    fontSize: 12,
    color: '#9ca3af',
    textTransform: 'uppercase',
    fontWeight: '600',
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 6,
  },
  cardDescription: {
    fontSize: 13,
    color: '#d1d5db',
    lineHeight: 18,
    marginBottom: 0,
  },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  cardButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    flex: 1,
    marginHorizontal: 2,
    justifyContent: 'center',
  },
  acceptButton: {
    backgroundColor: '#10b981',
  },
  saveButton: {
    backgroundColor: '#57d6d2',
  },
  ignoreButton: {
    backgroundColor: '#4b5563',
    borderWidth: 1,
    borderColor: '#6b7280',
  },
  rejectButton: {
    backgroundColor: '#4b5563',
    borderWidth: 1,
    borderColor: '#6b7280',
  },
  cardButtonText: {
    marginLeft: 4,
    fontSize: 12,
    fontWeight: '500',
    color: '#fff',
  },
  ignoreButtonText: {
    color: '#D2D2D2',
  },
  rejectButtonText: {
    color: '#ef4444',
  },
  
  // New styles for meeting features
  loadingSuggestion: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  loadingSuggestionText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#f9fafb',
    marginTop: 16,
  },
  loadingSubtext: {
    fontSize: 14,
    color: '#9ca3af',
    marginTop: 8,
  },
  loadingState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  timerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timerText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6366f1',
  },
  cardHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  
  // Fact Check styles
  factCheckContent: {
    flex: 1,
    paddingHorizontal: 0,
    paddingVertical: 8,
    paddingBottom: 100, // Add bottom padding to prevent overlap with tab buttons
  },
  factCheckHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#374151',
  },
  factCheckTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#f9fafb',
    marginLeft: 8,
    flex: 1,
  },
  factCheckClearButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  overallAssessment: {
    backgroundColor: '#1f2937',
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
    borderLeftWidth: 4,
    borderLeftColor: '#10b981',
  },
  assessmentLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#9ca3af',
    marginBottom: 8,
  },
  assessmentText: {
    fontSize: 16,
    color: '#f9fafb',
    lineHeight: 24,
  },
  statementsContainer: {
    marginBottom: 20,
  },
  statementsTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#f9fafb',
    marginBottom: 16,
  },
  statementCard: {
    backgroundColor: 'transparent',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#374151',
  },
  statementHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  confidenceLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: '#D2D2D2',
    backgroundColor: '#1C1C1C',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statementText: {
    fontSize: 14,
    color: '#ffffff',
    marginBottom: 6,
    lineHeight: 18,
    fontWeight: '600',
  },
  explanationText: {
    fontSize: 13,
    color: '#d1d5db',
    lineHeight: 18,
    marginBottom: 6,
  },
  
  // Explain styles
  explainScrollInner: {
    alignSelf: 'stretch',
    width: '100%',
  },
  explainContent: {
    flex: 1,
    padding: 16,
    paddingBottom: 100, // Add bottom padding to prevent overlap with tab buttons
  },
  explainHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#374151',
  },
  explainTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#f9fafb',
    marginLeft: 8,
    flex: 1,
  },
  summarySection: {
    backgroundColor: '#1f2937',
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
    borderLeftWidth: 4,
    borderLeftColor: '#6366f1',
  },
  summaryLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#9ca3af',
    marginBottom: 8,
  },
  summaryText: {
    fontSize: 16,
    color: '#f9fafb',
    lineHeight: 24,
  },
  explanationsContainer: {
    marginBottom: 48,
    alignSelf: 'stretch',
    width: '100%',
  },
  explanationsTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#f9fafb',
    marginBottom: 16,
  },
  explanationCard: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    marginHorizontal: 4,
    alignSelf: 'stretch',
    overflow: 'hidden',
    maxWidth: '100%',
  },
  explanationHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
    minWidth: 0,
    alignSelf: 'stretch',
  },
  conceptLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ffffff',
    marginLeft: 8,
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  explanationCardText: {
    fontSize: 13,
    color: '#D2D2D2',
    marginBottom: 6,
    lineHeight: 18,
    alignSelf: 'stretch',
    maxWidth: '100%',
  },
  relevanceSection: {
    marginTop: 4,
    backgroundColor: '#1C1C1C',
    padding: 12,
    borderRadius: 8,
    alignSelf: 'stretch',
    overflow: 'hidden',
    maxWidth: '100%',
  },
  relevanceLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#D2D2D2',
    marginBottom: 4,
  },
  takeawaysSectionHeading: {
    fontSize: 13,
    fontWeight: '700',
    color: '#F0F0F0',
    marginBottom: 6,
    alignSelf: 'stretch',
    maxWidth: '100%',
  },
  relevanceText: {
    fontSize: 14,
    color: '#D2D2D2',
    lineHeight: 20,
    alignSelf: 'stretch',
    maxWidth: '100%',
  },
  
  // Action buttons
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EBF4F6',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 16,
    gap: 8,
  },
  actionButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#114644',
    fontFamily: 'Outfit-SemiBold',
  },
  actionButtonDisabled: {
    opacity: 0.6,
  },
  factCheckRetryButton: {
    backgroundColor: '#374151',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 16,
  },
  factCheckRetryButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#f9fafb',
    textAlign: 'center',
  },
  // Sub-tab styles
  subTabContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 12,
    padding: 2,
    marginHorizontal: 0,
    marginVertical: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 4,
  },
  subTab: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 6,
    alignItems: 'center',
  },
  subTabActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  subTabText: {
    fontSize: 14,
    fontWeight: '500',
    color: 'rgba(255, 255, 255, 0.7)',
  },
  subTabTextActive: {
    color: '#ffffff',
    fontWeight: '600',
  },
  // History item styles
  historyItem: {
    backgroundColor: 'transparent',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: .5,
    borderColor: '#374151',
  },
  historyItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingBottom: 12,
  },
  historyTimestamp: {
    fontSize: 14,
    fontWeight: '600',
    color: '#9ca3af',
  },
  actionButtonResult: {
    padding: 8,
    borderRadius: 8,
    marginRight: 8,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  factCheckActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  // Save Meeting Modal Styles
  saveMeetingModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
  },
  saveMeetingModalContainer: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
    width: '100%',
  },
  saveMeetingModalContent: {
    backgroundColor: '#1A1B1D',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    padding: 24,
    paddingBottom: Platform.OS === 'android' ? 40 : 24,
  },
  saveMeetingModalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 8,
    textAlign: 'center',
  },
  saveMeetingModalSubtitle: {
    fontSize: 14,
    color: '#9ca3af',
    marginBottom: 20,
    textAlign: 'center',
  },
  saveMeetingModalInput: {
    backgroundColor: '#1a1a18',
    borderRadius: 8,
    padding: 16,
    fontSize: 16,
    color: '#fff',
    marginBottom: 20,
  },
  saveMeetingModalButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  saveMeetingModalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  saveMeetingModalCancelButton: {
    backgroundColor: '#374151',
    borderWidth: 1,
    borderColor: '#6b7280',
  },
  saveMeetingModalCancelButtonText: {
    color: '#9ca3af',
    fontSize: 16,
    fontWeight: '600',
  },
  saveMeetingModalSaveButton: {
    backgroundColor: '#57d6d2',
  },
  saveMeetingModalSaveButtonText: {
    color: '#1a1a18',
    fontSize: 16,
    fontWeight: '600',
  },
  // Legacy modal styles (for new context modal)
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 8,
    textAlign: 'center',
  },
  summaryModalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 8,
    textAlign: 'center',
    fontFamily: 'Outfit-SemiBold',
  },
  summaryModalSuccessContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(87, 214, 210, 0.2)',
    borderColor: 'rgba(87, 214, 210, 0.5)',
    borderWidth: 1,
    marginHorizontal: 20,
    marginTop: 16,
    marginBottom: 0,
    padding: 12,
    borderRadius: 8,
    gap: 8,
  },
  summaryModalSuccessText: {
    color: '#57d6d2',
    fontSize: 14,
    flex: 1,
    fontWeight: '500',
  },
  summaryModalSavedBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(87, 214, 210, 0.35)',
    backgroundColor: '#172E33',
  },
  summaryModalSavedBannerText: {
    color: '#ffffff',
    fontSize: 13,
    flex: 1,
    lineHeight: 18,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  modalCancelButton: {
    backgroundColor: '#374151',
    borderWidth: 1,
    borderColor: '#6b7280',
  },
  modalCancelButtonText: {
    color: '#9ca3af',
    fontSize: 16,
    fontWeight: '600',
  },
  modalDiscardButton: {
    backgroundColor: '#ef4444',
  },
  modalDiscardButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },

  // Meeting End Modal Styles
  meetingEndModalSubtitle: {
    fontSize: 14,
    color: '#D2D2D2',
    marginBottom: 24,
    textAlign: 'left',
  },
  meetingEndButtons: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  meetingEndDeleteButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  meetingEndDeleteButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: 'Outfit-SemiBold',
  },
  meetingEndSaveButton: {
    flex: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
  },
  meetingEndSaveButtonText: {
    color: '#175E5C',
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Outfit-SemiBold',
  },
  meetingEndEmailButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    marginTop: 12,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    backgroundColor: '#172E33',
    fontFamily: 'Outfit-SemiBold',
  },
  meetingEndEmailButtonText: {
    color: '#D7E9ED',
    fontSize: 16,
    fontWeight: '600',
  },
  meetingPreferredTitleKeyboardView: {
    flex: 1,
    justifyContent: 'flex-end',
    width: '100%',
  },
  meetingPreferredTitleDescription: {
    fontSize: 14,
    color: '#D2D2D2',
    marginBottom: 16,
    textAlign: 'left',
    lineHeight: 20,
  },
  meetingPreferredTitleInput: {
    backgroundColor: '#2C2C2E',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 16,
    fontSize: 16,
    color: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  meetingPreferredTitlePrimaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: '#0D9488',
    marginBottom: 12,
  },
  meetingPreferredTitleSecondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  meetingPreferredTitleButtonTextBlock: {
    flex: 1,
    gap: 2,
  },
  meetingPreferredTitlePrimaryLabel: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Outfit-SemiBold',
  },
  meetingPreferredTitlePrimaryHint: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 13,
    lineHeight: 18,
  },
  meetingPreferredTitleSecondaryLabel: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Outfit-SemiBold',
  },
  meetingPreferredTitleSecondaryHint: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 13,
    lineHeight: 18,
  },
  //
  meetingEndModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  meetingEndModalContainer: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
    width: '100%',
  },
  meetingEndModalContainerExpanded: {
    flex: 1,
  },
  meetingEndModalContent: {
    backgroundColor: '#1C1C1C',
    padding: 24,
    paddingBottom: Platform.OS === 'android' ? 60 : 36,
  },
  meetingEndModalContentExpanded: {
    flex: 1,
  },
  meetingEndModalTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#ffffff',
    marginBottom: 16,
    textAlign: 'left',
    lineHeight: 28,
  },
  meetingEndActions: {
    gap: 12,
  },
  meetingEndOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  meetingEndOptionPrimary: {
    backgroundColor: 'rgba(187, 247, 208, 0.95)',
    borderColor: 'rgba(134, 239, 172, 0.95)',
  },
  meetingEndOptionDanger: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  meetingEndOptionIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  meetingEndOptionIconPrimary: {
    backgroundColor: 'rgba(134, 239, 172, 0.9)',
  },
  meetingEndOptionIconDanger: {
    backgroundColor: 'rgba(248, 113, 113, 0.18)',
  },
  meetingEndOptionText: {
    flex: 1,
    gap: 2,
  },
  meetingEndOptionTitle: {
    color: '#E5E7EB',
    fontSize: 15,
    fontWeight: '600',
  },
  meetingEndOptionTitlePrimary: {
    color: '#14532d',
  },
  meetingEndOptionTitleDanger: {
    color: '#f9a8a8',
  },
  meetingEndOptionSubtitle: {
    color: '#9CA7B3',
    fontSize: 12,
    lineHeight: 16,
  },
  meetingEndOptionSubtitlePrimary: {
    color: 'rgba(22, 101, 52, 0.85)',
  },
  meetingEndOptionSubtitleDanger: {
    color: 'rgba(248, 113, 113, 0.85)',
  },
  meetingEndConfirm: {
    gap: 18,
  },
  meetingEndConfirmTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'left',
    marginVertical: 8,
  },
  meetingEndConfirmSubtitle: {
    color: '#D1D5DB',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'left',
    marginVertical: 8,
  },
  meetingEndWarningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.45)',
    backgroundColor: 'transparent',
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
  },
  meetingEndWarningText: {
    flex: 1,
    color: '#eab308',
    fontSize: 13,
    lineHeight: 18,
  },
  meetingEndConfirmButtons: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12, 
  },
  meetingEndConfirmButton: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily: 'Outfit-SemiBold',
  },
  meetingEndConfirmButtonSecondary: {
    borderColor: 'transparent',
    backgroundColor: 'rgba(255, 255, 255, 0.1)'
  },
  meetingEndConfirmButtonPrimary: {
    borderColor: 'transparent',
    backgroundColor: 'rgba(248, 113, 113, 0.85)',
  },
  meetingEndConfirmButtonSecondaryText: {
    color: '#E5E7EB',
    fontSize: 16,
    fontWeight: '600',
  },
  meetingEndConfirmButtonPrimaryText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  summaryTypeSheetPlaceholder: {
    flex: 1,
    minHeight: 1,
  },
  summaryTypeSheetWrapper: {
    flex: 1,
    minHeight: 400,
  },
  summaryTypeSheetBackground: {
    backgroundColor: '#1C1C1C',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  summaryTypeSheetHandle: {
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  summaryTypeSheetHeader: {
    paddingHorizontal: 24,
    paddingBottom: 12,
  },
  summaryTypeBackBtn: {
    padding: 4,
    marginBottom: 8,
  },
  summaryTypeLoading: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  summaryTypeScrollView: {
    maxHeight: Math.min(400, Dimensions.get('window').height * 0.5),
    flexGrow: 0,
  },
  summaryTypeScrollContent: {
    paddingHorizontal: 24,
    gap: 10,
    flexGrow: 1,
  },
  summaryTypeFooter: {
    paddingHorizontal: 24,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  summaryGeneratingContainer: {
    flex: 1,
    paddingTop: 12,
  },
  /** Full-width column: nav row, then title (must not use modalHeader — that is row and squashes title next to nav). */
  summaryGeneratingHeaderWrap: {
    zIndex: 10,
    elevation: 10,
    backgroundColor: '#0E0E0E',
    flexDirection: 'column',
    alignItems: 'stretch',
    paddingBottom: 8,
  },
  summaryGeneratingTitleBlock: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 4,
  },
  summaryGeneratingRowWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    transform: [{ translateY: -120 }],
  },
  summaryGeneratingRow: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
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
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.35)',
    backgroundColor: 'transparent',
    padding: 16,
    gap: 10,
  },
  summaryErrorText: {
    color: '#fbbf24',
    fontSize: 14,
    lineHeight: 20,
  },
  summaryRetryButton: {
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.45)',
  },
  summaryRetryButtonText: {
    color: '#fffff',
    fontSize: 13,
    fontWeight: '600',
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
  summaryTranscriptionBelowNotes: {
    marginTop: 24,
    paddingTop: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  unifiedNotesBlockCardTop: {
    marginTop: 0,
  },
  summaryEnhanceNotesButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minWidth: 120,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(13, 148, 136, 0.2)',
  },
  summaryEnhanceNotesButtonDisabled: {
    opacity: 0.5,
  },
  summaryEnhanceNotesButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0D9488',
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
    marginBottom: 4,
  },
  summaryNotesCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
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
  notesReadOnlyText: {
    fontSize: 14,
    lineHeight: 22,
    color: '#D1D5DB',
    marginTop: 4,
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
  summaryTranscriptCardActive: {
    borderColor: 'rgba(255, 217, 125, 0.85)',
    backgroundColor: 'rgba(255, 217, 125, 0.08)',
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
    color: '#FFFFFF',
    fontSize: 15,
    lineHeight: 22,
  },
  summaryTranscriptTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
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
  },
  summaryExplainTakeawaysBlock: {
    gap: 8,
    marginTop: 8,
  },
  summaryExplainTakeawayItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  summaryExplainTakeawayBullet: {
    color: '#9CA7B3',
    fontSize: 12,
    lineHeight: 17,
  },
  summaryExplainTakeawayLineText: {
    flex: 1,
    color: '#9CA7B3',
    fontSize: 12,
    lineHeight: 17,
  },
  summaryExplainRelevanceBlock: {
    gap: 4,
    marginTop: 8,
  },
  summaryExplainRelevanceTitle: {
    color: '#F9FAFB',
    fontSize: 13,
    fontWeight: '700',
  },
  summaryExplainRelevance: {
    color: '#9CA7B3',
    fontSize: 12,
    lineHeight: 17,
  },
  // New Context Modal Styles
  newContextModal: {
    backgroundColor: '#1a1a1a',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 20,
    padding: 24,
    width: '90%',
    maxWidth: 400,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 10,
  },
  newContextForm: {
    marginVertical: 16,
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputLabel: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 8,
  },
  newContextInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1C1C1C',
    borderRadius: 4,
    paddingVertical: 14,
    paddingHorizontal: 14,
    height: 45,
    gap: 8,
  },
  newContextInputField: {
    flex: 1,
    color: '#ffffff',
    fontSize: 16,
    padding: 0,
  },
  newContextTextAreaWrapper: {
    height: 100,
    alignItems: 'flex-start',
    paddingTop: 13,
  },
  newContextTextAreaField: {
    textAlignVertical: 'top',
    height: 80,
  },
  modalConfirmButton: {
    backgroundColor: 'rgba(123, 196, 127, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.2)',
  },
  modalConfirmButtonText: {
    color: '#0A0A0A',
    fontSize: 16,
    fontWeight: '600',
  },
  loadedMeetingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2a2a28',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    marginBottom: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: '#10b981',
  },
  loadedMeetingBannerText: {
    color: '#10b981',
    fontSize: 14,
    fontWeight: '600',
  },
  savedSuggestionsSection: {
    maxHeight: '40%',
    borderTopWidth: 1,
    borderTopColor: '#374151',
    backgroundColor: '#1a1a18',
  },
  savedSuggestionsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#2a2a28',
    gap: 8,
  },
  savedSuggestionsTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#10b981',
  },
  suggestionHistoryContent: {
    flex: 1,
    padding: 16,
    paddingBottom: 100, // Add bottom padding to prevent overlap with tab buttons
    maxHeight: '100%',
  },
  savedSuggestionsList: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  savedSuggestionCard: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  // Context Modal Styles
  contextModal: {
    backgroundColor: '#1a1a1a',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 20,
    padding: 24,
    width: '90%',
    maxWidth: 400,
    maxHeight: '80%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 10,
  },
  contextModalList: {
    maxHeight: 400,
    marginVertical: 16,
    paddingHorizontal: 4,
  },
  contextModalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 20,
    marginBottom: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    minHeight: 60,
  },
  contextModalOptionSelected: {
    backgroundColor: 'rgba(255, 217, 125, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.15)',
  },
  contextModalOptionText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '500',
  },
  contextModalOptionTextSelected: {
    color: '#0A0A0A',
    fontWeight: '600',
  },
  addContextButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 20,
    backgroundColor: 'rgba(123, 196, 127, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.2)',
    marginBottom: 20,
    gap: 8,
    minHeight: 60,
  },
  addContextButtonText: {
    color: '#0A0A0A',
    fontSize: 16,
    fontWeight: '600',
  },
  // Context Screen Styles
  contextScreen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#1A1B1D',
    zIndex: 1000,
    paddingHorizontal: 12,
    paddingVertical: 16,
  },
  contextScreenHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 60,
    paddingHorizontal: 12,
    paddingBottom: 16,
  },
  contextScreenTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ffffff',
    flex: 1,
    textAlign: 'center',
  },
  headerSpacer: {
    width: 24,
  },
  contextBackButton: {
    padding: 8,
  },
  contextScreenList: {
    flex: 1,
  },
  contextScreenListContent: {
    paddingHorizontal: 12,
    paddingBottom: 120,
    paddingTop: 16,
  },
  currentContextCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 20,
    padding: 13,
    marginBottom: 16,
  },
  currentContextHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  currentContextHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  currentContextTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  currentContextTimestamp: {
    color: '#9CA7B3',
    fontSize: 12,
    fontWeight: '500',
  },
  currentContextName: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 4,
  },
  currentContextDescription: {
    color: '#D1D5DB',
    fontSize: 13,
    lineHeight: 18,
  },
  contextItemsContainer: {
    gap: 6,
  },
  emptyContextText: {
    color: '#9CA7B3',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 40,
  },
  createContextCard: {
    marginTop: 16,
    gap: 12,
  },
  editContextCard: {
    gap: 12,
  },
  editContextSubtitle: {
    color: '#E5E7EB',
    fontSize: 16,
    fontWeight: '600',
  },
  createContextDescription: {
    color: '#E5E7EB',
    fontSize: 13,
    lineHeight: 19,
  },
  contextCreateButton: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  contextCreateButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  contextForm: {
    marginTop: 4,
    gap: 14,
  },
  contextFormButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  contextFormButton: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 14,
    borderWidth: 1,
  },
  contextFormCancelButton: {
    borderColor: 'rgba(255, 255, 255, 0.18)',
    backgroundColor: 'transparent',
  },
  contextFormCancelButtonText: {
    color: '#E5E7EB',
    fontSize: 13,
    fontWeight: '600',
  },
  contextFormPrimaryButton: {
    borderColor: 'rgba(99, 102, 241, 0.4)',
    backgroundColor: 'rgba(99, 102, 241, 0.8)',
  },
  contextFormPrimaryButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  contextOptionMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingRight: 6,
  },
  contextOptionEditButton: {
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contextScreenOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 16,
    minHeight: 60,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 18,
    marginBottom: 6,
    alignSelf: 'stretch',
  },
  contextScreenOptionSelected: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 2,
    borderColor: 'rgba(255, 217, 125, 0.85)',
  },
  contextScreenOptionText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '500',
  },
  contextScreenOptionTextSelected: {
    color: '#ffffff',
    fontWeight: '600',
  },
  contextOptionContent: {
    flex: 1,
  },
  contextScreenOptionDate: {
    color: '#9ca3af',
    fontSize: 12,
    marginTop: 2,
  },
  contextScreenOptionDateSelected: {
    color: '#cccccc',
  },
  summaryScreenOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#0E0E0E',
    zIndex: 9998,
    elevation: 9998,
  },
  /** Full-screen overlay for Summary modal - covers tab bar */
  summaryModalOverlay: {
    flex: 1,
    backgroundColor: '#0E0E0E',
    zIndex: 99999,
    elevation: 99999,
  },
  summaryModalNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 4,
  },
  summaryModalBackButton: {
    padding: 8,
    minWidth: 40,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryModalShareButton: {
    padding: 8,
    minWidth: 40,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: 'transparent',
  },
  // Modal Styles
  modalContainer: {
    flex: 1,
    backgroundColor: '#0E0E0E',
    overflow: 'hidden',  
  },
  modalHeader: {
    padding:16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  /** Title row (back + share live in summaryModalNavRow above). */
  summaryTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  /** Header block for summary: column so title row is above date row */
  summaryHeaderColumn: {
    padding: 16,
    flexDirection: 'column',
  },
  summaryModalTitleLeft: {
    flex: 1,
    textAlign: 'left',
    marginBottom: 0,
  },
  backButton: {
    marginRight: 16,
  },
  modalHeaderContent: {
    flex: 1,
    marginRight: 16,
  },
  modalDate: {
    fontSize: 14,
    color: '#9ca3af',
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
  summaryTab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 4,
    marginRight: 8,
    gap: 6,
    backgroundColor: '#231F20',
  },
  summaryTabInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  summaryTabLockIcon: {
    marginTop: 1,
  },
  summaryAskAiLocked: {
    marginHorizontal: 16,
    marginBottom: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.35)',
    backgroundColor: 'rgba(251, 191, 36, 0.08)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  summaryAskAiLockedText: {
    flex: 1,
    color: '#fbbf24',
    fontSize: 15,
    fontWeight: '600',
  },
  activeTab: {
    backgroundColor: '#EBF4F6',
  },
  modalContent: {
    flex: 1,
    backgroundColor: '#0E0E0F',
  },
  // Transcript Styles
  speakerLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0D9488',
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  // Suggestions Styles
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
    paddingHorizontal: 0,
    paddingVertical: 8,
  },
  factCheckCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 12,
    padding: 8,
    marginBottom: 8,
    marginHorizontal: 0,
    gap: 4,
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
  // Suggestion Button Styles
  suggestionActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
    gap: 12,
  },
  suggestionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    gap: 6,
  },
  saveSuggestionButton: {
    backgroundColor: '#0D9488',
  },
  ignoreSuggestionButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    color: '#ffffff',
  },
  suggestionButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ffffff',
  },
  saveSuggestionButtonText: {
    color: '#ffffff',
  },
  generateSuggestionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#6366f1',
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: 8,
    marginTop: 16,
    gap: 6,
  },
  generateSuggestionButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  // ========== EMPTY TRANSCRIPT REDESIGN ==========
emptyTranscriptRedesign: {
  flex: 1,
  paddingHorizontal: 20,
  paddingTop: 12,
  gap: 24,
},
tabCard: {
  paddingVertical: 12,
  paddingHorizontal: 20,
  minWidth: 100,
  alignItems: 'center',
  justifyContent: 'center',
  marginRight: 0,
  backgroundColor: 'transparent',
  borderWidth: 0,
},

// Welcome Header
welcomeHeader: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 10,
},
welcomeLogo: {
  width: 26,
  height: 26,
},
welcomeText: {
  flex: 1,
  fontSize: 18,
  fontWeight: '600',
  color: '#FFFFFF',
  letterSpacing: -0.2,
  marginBottom: 16,
  marginLeft: 16,
},
refreshButton: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 4,
  opacity: 0.8,
},
headerControlButton: {
  width: 40,
  height: 40,
  borderRadius: 20,
  alignItems: 'center',
  justifyContent: 'center',
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.2,
  shadowRadius: 4,
  elevation: 2,
},
headerPlayButton: {
  backgroundColor: '#FFFFFF',
},
headerPauseButton: {
  backgroundColor: '#fbbf24',
},
headerStopButton: {
  width: 40,
  height: 40,
  borderRadius: 20,
  backgroundColor: '#ef4444',
  alignItems: 'center',
  justifyContent: 'center',
  shadowColor: '#ef4444',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.3,
  shadowRadius: 4,
  elevation: 2,
},
card: { 
  backgroundColor: 'rgba(24, 26, 31, 0.95)',
  borderRadius: 16,
  padding: 16,
  borderWidth: 2,
  borderColor: 'rgba(24, 26, 31, 0.95)',
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.25,
  shadowRadius: 14,
  elevation: 3,
  boxShadow: 'inset 25px 25px 15px 0 rgba(0, 76, 255, 0.07)',
},
// Hero Card
heroCard: {
  margin: 16
},
heroCardHeader: {
  flexDirection: 'row',
  alignItems: 'center',
  marginBottom: 12,
},
heroIconContainer: {
  width: 48,
  height: 48,
  borderRadius: 24,
  backgroundColor: 'rgba(13, 15, 19, 0.95)',
  alignItems: 'center',
  justifyContent: 'center',
  // Outer shadow (pushed out)
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 3 },
  shadowOpacity: 0.4,
  shadowRadius: 6,
  elevation: 4,
  boxShadow: 'inset 10px 10px 5px 0 rgba(0, 76, 255, 0.11)',
},
heroIconInner: {
  width: 40,
  height: 40,
  borderRadius: 20,
  backgroundColor: 'rgba(13, 15, 19, 0.95)',
  alignItems: 'center',
  justifyContent: 'center',
  // Inner shadow (recessed look)
  borderWidth: 1,
  borderColor: 'rgba(0, 0, 0, 0.5)',
  borderBottomColor: 'rgba(255, 255, 255, 0.03)',
  borderRightColor: 'rgba(255, 255, 255, 0.03)',
},
startRecordingButton: {
  backgroundColor: '#FFFFFF',
  borderRadius: 14,
  paddingVertical: 11,
  paddingHorizontal: 24,
  alignSelf: 'stretch',
  shadowColor: '#FFFFFF',
  shadowOffset: { width: 0, height: 1 },
  shadowOpacity: 0.12,
  shadowRadius: 4,
  elevation: 2,
},
startRecordingButtonDisabled: {
  opacity: 0.5,
},
startRecordingButtonText: {
  color: '#0A0A0A',
  fontSize: 14,
  fontWeight: '700',
  letterSpacing: -0.2,
  textAlign: 'center',
},
// Hero Recording Controls
heroRecordingControls: {
  flexDirection: 'row',
  gap: 12,
  width: '100%',
},

// Section Headers (reusable)
sectionHeader: {
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'center',
  marginBottom: 12,
  paddingHorizontal: 2,
},
sectionTitle: {
  fontSize: 16,
  fontWeight: '700',
  color: '#FFFFFF',
  letterSpacing: -0.3,
},
seeAllText: {
  fontSize: 13,
  color: '#FFFFFF',
  fontWeight: '600',
},

// Recommended Section
recommendedSection: {
  paddingHorizontal: 16
},
recommendedGrid: {
  flexDirection: 'row',
  gap: 12,
},

recommendedActiveCard: {
  borderWidth: 2,
  borderColor: 'rgba(123, 196, 127, 0.6)', // Verde uniforme
  backgroundColor: 'rgba(123, 196, 127, 0.08)', // Tint verde sutil
  shadowColor: '#0D9488',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.25,
  shadowRadius: 12,
  elevation: 6,
},

// Feature Cards
recommendedScrollContent: {
  paddingRight: 20,
  gap: 12,
  flexDirection: 'row',
},
featureCardInScroll: {
  marginRight: 0,
},
featureCardActive: {
  color: '#5FA6B8',
  borderBottomWidth: 1,
  borderBottomColor: '#5FA6B8',
  borderWidth: 0,
  borderTopWidth: 0,
  borderLeftWidth: 0,
  borderRightWidth: 0,
  paddingBottom: 10,
},
featureCardTitleRow: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 6,
},
  featureCard: {
    flex: 1,
    backgroundColor: 'transparent',
    borderRadius: 0,
    padding: 0,
    borderWidth: 0,
    borderColor: 'transparent',
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
featureIconContainer: {
  width: 41,
  height: 41,
  borderRadius: 8,
  backgroundColor: 'rgba(64, 66, 74, 0.6)',
  alignItems: 'center',
  justifyContent: 'center',
  marginBottom: 10,
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 1 },
  shadowOpacity: 0.2,
  shadowRadius: 4,
  elevation: 2,
},
featureIconInner: {
  width: 40,
  height: 40,
  borderRadius: 8,
  backgroundColor: 'rgba(26, 27, 31, 0.94)',
  alignItems: 'center',
  justifyContent: 'center',
  borderWidth: 1,
  borderColor: 'rgba(255, 255, 255, 0.06)',
  boxShadow: 'inset 3px 3px 1px 0 rgba(63, 65, 73, 0.21)',
},
featureCardContent: {
  gap: 4,
},
featureCardTitle: {
  fontSize: 14,
  fontWeight: '500',
  color: '#FFFFFF',
  letterSpacing: -0.2,
},
featureCardDescription: {
  fontSize: 11,
  color: '#9CA3AF',
  lineHeight: 15,
},

// Recent Recordings
sectionTitleContainer: {
  gap: 6,
},
refreshText: {
  fontSize: 12,
  color: '#FFFFFF',
  fontWeight: '500',
},
recentSection: {
  marginHorizontal: 16,
},
recentLoading: {
  width: '100%',
  minHeight: 200,
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  paddingHorizontal: 20,
  paddingVertical: 32,
  gap: 10,
},
recentLoadingText: {
  fontSize: 13,
  color: '#FFFFFF',
},
recentEmpty: {
  backgroundColor: 'rgba(30, 33, 39, 0.5)',
  borderRadius: 14,
  padding: 20,
  borderWidth: 1,
  borderColor: 'rgba(255, 255, 255, 0.06)',
  alignItems: 'center',
  gap: 12,
},
recentEmptyText: {
  fontSize: 13,
  color: '#6B7280',
  fontStyle: 'italic',
},
recentEmptyTitle: {
  fontSize: 15,
  fontWeight: '600',
  color: '#E5E7EB',
  textAlign: 'center',
},
recentEmptySubtitle: {
  fontSize: 13,
  color: '#6B7280',
  textAlign: 'center',
  lineHeight: 18,
},
recentList: {
  gap: 10,
},
recentItem: {
  backgroundColor: '#0A0A0A',
  borderRadius: 12,
  padding: 16,
  marginBottom: 12,
  gap: 8,
  borderWidth: .4,
  borderColor: '#2D3339',
},
recentItemHeader: {
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'center',
  marginBottom: 4,
},
recentItemDate: {
  fontSize: 12,
  color: '#FFFFFF',
  fontWeight: '400',
},
recentItemStatusDot: {
  width: 8,
  height: 8,
  borderRadius: 4,
  backgroundColor: '#83FFF9',
},
recentItemName: {
  fontSize: 16,
  fontWeight: '700',
  color: '#FFFFFF',
  marginBottom: 4,
},
recentItemDescription: {
  fontSize: 12,
  color: '#FFFFFF',
  fontWeight: '400',
  opacity: 0.8,
  lineHeight: 18,
},
recentInProgressBadge: {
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
recentInProgressText: {
  fontSize: 11,
  fontWeight: '600',
  color: '#FBBF24',
},
recentItemMetaRow: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 8,
},
recentItemLanguage: {
  fontSize: 12,
  color: '#9CA3AF',
},
recentItemDuration: {
  fontSize: 12,
  color: 'rgb(27, 100, 184)',
  fontWeight: '600',
},
recentIconCircle: {
  width: 36,
  height: 36,
  borderRadius: 18,
  backgroundColor: 'rgba(123, 196, 127, 0.15)',
  alignItems: 'center',
  justifyContent: 'center',
  borderWidth: 1,
  borderColor: 'rgba(123, 196, 127, 0.3)',
},
recentItemContent: {
  flex: 1,
  gap: 4,
},
recentItemMeta: {
  fontSize: 12,
  color: '#9CA3AF',
},
fixedButtonContainer: {
  paddingHorizontal: 20,
  paddingBottom: 12,
  paddingTop: 8,
},
floatingRecordButton: {
  backgroundColor: 'rgb(96, 159, 97)',
  borderRadius: 16,
  paddingVertical: 16,
  paddingHorizontal: 24,
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.3,
  shadowRadius: 8,
  elevation: 8,
},
floatingRecordButtonInner: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 10,
},
floatingRecordButtonText: {
  color: '#FFFFFF',
  fontSize: 18,
  fontWeight: '600',
  letterSpacing: 0.3,
},
quickActionsContainer: {
  flexDirection: 'row',
  gap: 12,
  paddingHorizontal: 4,
},
quickActionCard: {
  flex: 1,
},
personalityPromptOverlay: {
  flex: 1,
  backgroundColor: 'rgba(0, 0, 0, 0.7)',
  justifyContent: 'center',
  alignItems: 'center',
  paddingHorizontal: 24,
},
personalityPromptContainer: {
  width: '100%',
  maxWidth: 400,
  backgroundColor: '#000000',
  borderRadius: 24,
  borderWidth: .5,
  borderColor: '#8E8E8E',
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.5,
  shadowRadius: 24,
  elevation: 16,
},
personalityPromptContent: {
  padding: 32,
  alignItems: 'center',
},
personalityPromptIconContainer: {
  width: 80,
  height: 80,
  borderRadius: 40,
  backgroundColor: 'rgba(87, 214, 210, 0.15)',
  justifyContent: 'center',
  alignItems: 'center',
  marginBottom: 24,
},
personalityPromptTitle: {
  fontSize: 24,
  fontWeight: '700',
  color: '#FFFFFF',
  textAlign: 'center',
  marginBottom: 12,
  letterSpacing: 0,
  lineHeight: 28,
  fontFamily: 'Outfit-SemiBold',
},
personalityPromptDescription: {
  fontSize: 15,
  color: 'rgba(255, 255, 255, 0.8)',
  textAlign: 'center',
  lineHeight: 22,
  marginBottom: 16,
},
personalityPromptNote: {
  fontSize: 13,
  color: 'rgba(255, 255, 255, 0.6)',
  textAlign: 'center',
  marginBottom: 32,
  fontStyle: 'italic',
},
personalityPromptButtons: {
  flexDirection: 'column',
  gap: 12,
  width: '100%',
},
personalityPromptButtonSecondary: {
  width: '100%',
  paddingVertical: 14,
  paddingHorizontal: 24,
  borderRadius: 24,
  backgroundColor: '#F2F2F7',
  alignItems: 'center',
  justifyContent: 'center',
},
personalityPromptButtonSecondaryText: {
  color: '#175E5C',
  fontSize: 16,
  fontWeight: '700',
  letterSpacing: 0,
  fontFamily: 'Outfit-SemiBold',
  lineHeight: 20,
},
personalityPromptButtonPrimary: {
  width: '100%',
  height: 50,
  borderRadius: 24,
  backgroundColor: '#0D9488',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 10,
  padding: 10,
},
personalityPromptButtonPrimaryText: {
  color: '#FFFFFF',
  fontSize: 16,
  fontWeight: '700',
  letterSpacing: 0,
  lineHeight: 20,
  fontFamily: 'Outfit-SemiBold',
},

// ===== HERO CONTENT =====

heroContent: {
  paddingHorizontal: 16,
  paddingBottom: 32,
},

heroGreeting: {
  fontSize: 18,
  fontWeight: '400',
  color: '#FFFFFF',
  marginBottom: 16,
  marginTop: 24,
},

// Estado: No escuchando
heroTitle: {
  fontSize: 32,
  color: '#FFFFFF',
  marginBottom: 12,
  letterSpacing: -0.5,
  lineHeight: 40,
},

heroSubtitle: {
  fontSize: 15,
  color: 'rgba(255, 255, 255, 0.6)',
  lineHeight: 22,
  marginBottom: 24,
},

startSessionButton: {
  backgroundColor: '#172E33',
  borderRadius: 10,
  paddingVertical: 5,
  paddingHorizontal: 24,
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 10,
  borderWidth: .3,
  borderColor: '#D7E9ED',
},

startSessionButtonDisabled: {
  opacity: 0.5,
},

startSessionButtonText: {
  color: '#D7E9ED',
  fontSize: 14,
  fontWeight: '600',
},

// Estado: Escuchando
heroListeningTitle: {
  fontSize: 32,
  fontWeight: '700',
  color: '#FFFFFF',
  marginBottom: 24,
  letterSpacing: -0.5,
  lineHeight: 40,
},

backToNotesButton: {
  backgroundColor: '#EBF4F6',
  borderRadius: 14,
  paddingVertical: 14,
  paddingHorizontal: 18,
  flexDirection: 'row',
  alignItems: 'center',
  gap: 12,
  justifyContent: 'space-between',
},

recordingIndicator: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 8,
},

recordingDot: {
  width: 10,
  height: 10,
  borderRadius: 5,
  backgroundColor: '#EF4444',
},

recordingTime: {
  fontSize: 15,
  fontWeight: '600',
  color: '#0A0A0A',
},

backToNotesText: {
  fontSize: 14,
  color: '#172E33',
  flex: 1,
  justifyContent: 'flex-end',
  textAlign: 'right',
  fontWeight: '700',
},

// Session Active Container
sessionActiveContainer: {
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'center',
  paddingHorizontal: 16,
  paddingBottom: 12,
},
notepadButton: {
  padding: 8,
  position: 'relative',
},
notepadBadge: {
  position: 'absolute',
  top: 6,
  right: 6,
  width: 6,
  height: 6,
  borderRadius: 3,
  backgroundColor: '#0D9488',
},
sessionActiveTitle: {
  fontSize: 20,
  fontWeight: '600',
  color: '#FFFFFF',
  lineHeight: 20,
  letterSpacing: 0,
},
bottomDock: {
  position: 'absolute',
  left: 0,
  right: 0,
  bottom: 0,
  paddingTop: 12,
  paddingBottom: 22,
  paddingHorizontal: 18,
  backgroundColor: 'rgba(12,12,12,0.92)',
  borderTopWidth: 1,
  borderTopColor: 'rgba(255,255,255,0.08)',
},

waveRow: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 14,
  paddingBottom: 14,
},

waveTime: {
  color: 'rgba(255,255,255,0.9)',
  fontSize: 14,
  fontWeight: '600',
  minWidth: 52,
  textAlign: 'center',
},

afkBarButton: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  paddingVertical: 10,
  paddingHorizontal: 14,
  marginBottom: 10,
  borderRadius: 14,
  backgroundColor: 'rgba(13,148,136,0.25)',
  borderWidth: 1,
  borderColor: 'rgba(13,148,136,0.45)',
},
afkBarButtonActive: {
  backgroundColor: 'rgba(251,191,36,0.2)',
  borderColor: 'rgba(251,191,36,0.45)',
},
afkBarButtonPending: {
  opacity: 0.55,
},
afkBarButtonText: {
  color: '#FFFFFF',
  fontSize: 14,
  fontWeight: '600',
},

controlsRow: {
  flexDirection: 'row',
  alignItems: 'flex-end',
  justifyContent: 'space-between',
  paddingBottom: 16,
},

controlCol: {
  alignItems: 'center',
  gap: 8,
  width: 90,
},

controlLabel: {
  color: 'rgba(255,255,255,0.72)',
  fontSize: 12,
},

secondaryBtn: {
  width: 58,
  height: 58,
  borderRadius: 29,
  backgroundColor: 'rgba(255,255,255,0.12)',
  alignItems: 'center',
  justifyContent: 'center',
},

primaryBtn: {
  width: 72,
  height: 72,
  borderRadius: 36,
  backgroundColor: '#FFFFFF',
  alignItems: 'center',
  justifyContent: 'center',
},

primaryInner: {
  width: 56,
  height: 56,
  borderRadius: 28,
  backgroundColor: 'rgba(0,0,0,0.08)',
  alignItems: 'center',
  justifyContent: 'center',
},
statusDot: {
  width: 6,
  height: 6,
  borderRadius: 5,
  marginRight: 8,
  backgroundColor: '#57D6D2',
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
meetingEndModalHeaderActions: {
  flexDirection: 'row',
  justifyContent: 'flex-end',
  alignItems: 'center',
  gap: 10,
},

afkCatchupOverlay: {
  flex: 1,
  backgroundColor: 'rgba(0,0,0,0.55)',
  justifyContent: 'center',
  paddingHorizontal: 20,
},
afkCatchupCard: {
  backgroundColor: '#141414',
  borderRadius: 16,
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.1)',
  padding: 16,
},
afkCatchupHeader: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 10,
  marginBottom: 10,
},
afkCatchupTitle: {
  flex: 1,
  color: '#FFFFFF',
  fontSize: 18,
  fontWeight: '700',
},
afkCatchupMeta: {
  color: '#9CA7B3',
  fontSize: 12,
  marginBottom: 8,
},
afkCatchupOverview: {
  color: '#E5E7EB',
  fontSize: 15,
  lineHeight: 22,
  marginBottom: 10,
},
afkCatchupPoints: {
  marginBottom: 12,
  gap: 6,
},
afkCatchupPointLine: {
  color: '#D1D5DB',
  fontSize: 14,
  lineHeight: 20,
},
afkCatchupScroll: {
  maxHeight: 220,
  marginBottom: 12,
},
afkCatchupLine: {
  paddingVertical: 8,
  borderBottomWidth: StyleSheet.hairlineWidth,
  borderBottomColor: 'rgba(255,255,255,0.08)',
},
afkCatchupLineMeta: {
  color: '#9CA7B3',
  fontSize: 11,
  marginBottom: 4,
},
afkCatchupLineText: {
  color: '#F3F4F6',
  fontSize: 14,
  lineHeight: 20,
},
afkCatchupDismiss: {
  backgroundColor: '#0D9488',
  borderRadius: 12,
  paddingVertical: 12,
  alignItems: 'center',
},
afkCatchupDismissText: {
  color: '#FFFFFF',
  fontSize: 16,
  fontWeight: '600',
},
});
