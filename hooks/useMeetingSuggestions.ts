import { useSettings } from '@/contexts/SettingsContext';
import { useCallback, useEffect, useRef, useState } from 'react';
import { meetingApi, MeetingSuggestion } from '../api/meetingApi';
import { useMaxWordCount } from './useMaxWordCount';

// Extended interface with ID for local state management
interface MeetingSuggestionWithId extends MeetingSuggestion {
  id: string;
}

interface UseMeetingSuggestionsProps {
  transcription: string;
  contextId?: string;
  isListening: boolean;
  /** Gate suggestions by session: no work when null; only apply response if session still matches. */
  getCurrentSessionId?: () => string | null;
  /** Called when a network error occurs (e.g. to show Connection Lost). */
  onNetworkError?: () => void;
}

export const useMeetingSuggestions = ({ 
  transcription, 
  contextId, 
  isListening,
  getCurrentSessionId,
  onNetworkError,
}: UseMeetingSuggestionsProps) => {
  const { uiLanguage } = useSettings();
  const [suggestions, setSuggestions] = useState<MeetingSuggestionWithId[]>([]);
  const [currentSuggestion, setCurrentSuggestion] = useState<MeetingSuggestionWithId | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usedTitles, setUsedTitles] = useState<string[]>([]);
  const [isManualGeneration, setIsManualGeneration] = useState(false);
  const [hasGeneratedFirst, setHasGeneratedFirst] = useState(false);
  
  const { maxWordCount } = useMaxWordCount();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backgroundTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const generateSuggestionRef = useRef<(() => Promise<void>) | null>(null);
  const usedTitlesRef = useRef<string[]>([]);
  const transcriptionRef = useRef<string>('');

  // Queue for preloaded suggestions
  const preloadedSuggestionsRef = useRef<MeetingSuggestionWithId[]>([]);
  const isBackgroundLoadingRef = useRef<boolean>(false);
  const backgroundPromiseRef = useRef<Promise<MeetingSuggestionWithId | null> | null>(null);
  // Abort in-flight suggestion requests when session ends so responses are never applied
  const suggestionAbortControllerRef = useRef<AbortController>(new AbortController());

  // Helper function to limit transcription
  const getLimitedTranscription = useCallback(() => {
    const transcription = transcriptionRef.current;
    const lines = transcription.split('\n').filter(line => line.trim().length > 0);
    
    if (lines.length > 15) {
      const last15Lines = lines.slice(-15);
      return last15Lines.join('\n');
    } else if (lines.length === 1 && transcription.length > 5000) {
      return transcription.slice(-5000);
    } else {
      return transcription;
    }
  }, []);

  // Generate a suggestion in the background. Session-gated; aborted when session ends.
  const generateSuggestionBackground = useCallback(async (): Promise<MeetingSuggestionWithId | null> => {
    const sessionId = getCurrentSessionId?.() ?? null;
    if (sessionId === null) return null;
    if (!transcriptionRef.current.trim() || isBackgroundLoadingRef.current) return null;

    const sessionIdAtStart = sessionId;
    isBackgroundLoadingRef.current = true;
    console.log('🔄 Starting background suggestion generation...', maxWordCount, 'max word count');

    try {
      const limitedTranscription = getLimitedTranscription();
      const signal = suggestionAbortControllerRef.current.signal;

      const suggestion = await meetingApi.generateSuggestion({
        transcription: limitedTranscription,
        usedTitles: usedTitlesRef.current,
        contextId,
        maxWordCount,
      }, { signal, languageCode: uiLanguage });

      const sessionWhenDone = getCurrentSessionId?.() ?? null;
      if (sessionWhenDone !== sessionIdAtStart) {
        console.log('🚫 Ignoring background suggestion - session changed');
        return null;
      }

      console.log('✅ Background suggestion received:', suggestion);

      const suggestionWithId = { ...suggestion, id: `${Date.now()}-${Math.random()}` };
      preloadedSuggestionsRef.current = [...preloadedSuggestionsRef.current, suggestionWithId];
      const newUsedTitles = [...usedTitlesRef.current, suggestion.title];
      setUsedTitles(newUsedTitles);
      usedTitlesRef.current = newUsedTitles;
      console.log('✅ Background suggestion added to queue. Queue size:', preloadedSuggestionsRef.current.length);
      return suggestionWithId;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        console.log('🛑 Background suggestion aborted (session ended)');
        return null;
      }
      console.error('❌ Error generating background suggestion:', err);
      if (err instanceof Error && (err.message.includes('network') || err.message.includes('Network') || err.message === 'Network request failed')) {
        onNetworkError?.();
      }
      return null;
    } finally {
      isBackgroundLoadingRef.current = false;
      backgroundPromiseRef.current = null;
    }
  }, [contextId, maxWordCount, getLimitedTranscription, getCurrentSessionId, onNetworkError, uiLanguage]);

  // Generate a new suggestion (main function, sets loading state). No-op when no active session.
  const generateSuggestion = useCallback(async (isManual = false) => {
    if (getCurrentSessionId?.() == null) return;
    console.log('🤖 generateSuggestion called:', {
      transcriptionLength: transcriptionRef.current.trim().length,
      isLoading,
      isManual,
      preloadedCount: preloadedSuggestionsRef.current.length
    });
    if (!transcriptionRef.current.trim() || isLoading) {
      console.log('🤖 generateSuggestion skipped:', { 
        noTranscription: !transcriptionRef.current.trim(),
        isLoading 
      });
      return;
    }

    // Check if we have a preloaded suggestion
    if (preloadedSuggestionsRef.current.length > 0) {
      console.log('📦 Using preloaded suggestion');
      const preloaded = preloadedSuggestionsRef.current.shift()!;
      setCurrentSuggestion(preloaded);
      setSuggestions(prev => [preloaded, ...prev]);
      
      // Start background generation for next suggestion
      if (!isBackgroundLoadingRef.current && !backgroundPromiseRef.current) {
        backgroundPromiseRef.current = generateSuggestionBackground();
      }
      return;
    }

    // Check if background generation is in progress
    if (backgroundPromiseRef.current) {
      console.log('⏳ Waiting for background suggestion to complete...');
      setIsLoading(true);
      try {
        const suggestion = await backgroundPromiseRef.current;
        if (suggestion) {
          const index = preloadedSuggestionsRef.current.findIndex(s => s.id === suggestion.id);
          if (index !== -1) {
            preloadedSuggestionsRef.current.splice(index, 1);
          }
          setCurrentSuggestion(suggestion);
          setSuggestions(prev => [suggestion, ...prev]);
          if (!isBackgroundLoadingRef.current) {
            backgroundPromiseRef.current = generateSuggestionBackground();
          }
        } else {
          throw new Error('Background generation failed');
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          setIsLoading(false);
          return;
        }
        console.log('⚠️ Background suggestion failed, generating normally...');
      } finally {
        setIsLoading(false);
      }
      return;
    }

    console.log('🤖 Starting suggestion generation...');
    setIsLoading(true);
    setError(null);
    if (isManual) {
      setIsManualGeneration(true);
    }

    try {
      const limitedTranscription = getLimitedTranscription();
      const signal = suggestionAbortControllerRef.current.signal;
      console.log('🌐 Calling meetingApi.generateSuggestion with:', {
        originalLength: transcriptionRef.current.length,
        limitedLength: limitedTranscription.length,
        usedTitlesCount: usedTitlesRef.current.length,
        contextId,
        maxWordCount
      });

      const suggestion = await meetingApi.generateSuggestion({
        transcription: limitedTranscription,
        usedTitles: usedTitlesRef.current,
        contextId,
        maxWordCount,
      }, { signal, languageCode: uiLanguage });

      console.log('✅ Suggestion received:', suggestion);

      const suggestionWithId = { ...suggestion, id: `${Date.now()}-${Math.random()}` };
      setSuggestions(prev => [suggestionWithId, ...prev]);
      setCurrentSuggestion(suggestionWithId);
      
      const newUsedTitles = [...usedTitlesRef.current, suggestion.title];
      setUsedTitles(newUsedTitles);
      usedTitlesRef.current = newUsedTitles;
      
      console.log('✅ Suggestion added to state:', suggestionWithId);
      
      // Start background generation for next suggestion
      if (!isBackgroundLoadingRef.current && !backgroundPromiseRef.current) {
        backgroundPromiseRef.current = generateSuggestionBackground();
      }
      
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      console.error('❌ Error generating suggestion:', err);
      let errorMessage = 'Failed to generate suggestion';
      if (err instanceof Error) {
        if (err.message.includes('network') || err.message.includes('Network') || err.message === 'Network request failed') {
          errorMessage = 'Network error: Please check your internet connection and ensure the server is running';
          onNetworkError?.();
        } else if (err.message.includes('401')) {
          errorMessage = 'Authentication error: Please log in again';
        } else if (err.message.includes('500')) {
          errorMessage = 'Server error: Please try again later';
        } else {
          errorMessage = err.message;
        }
      }
      setError(errorMessage);
    } finally {
      setIsLoading(false);
      if (isManual) {
        setIsManualGeneration(false);
      }
    }
  }, [contextId, maxWordCount, isLoading, generateSuggestionBackground, getLimitedTranscription, getCurrentSessionId, onNetworkError, uiLanguage]);

  // Update the refs whenever they change
  useEffect(() => {
    generateSuggestionRef.current = generateSuggestion;
  }, [generateSuggestion]);

  useEffect(() => {
    usedTitlesRef.current = usedTitles;
  }, [usedTitles]);

  useEffect(() => {
    transcriptionRef.current = transcription;
  }, [transcription]);

  // DISABLED: No automatic timer - only generate on user action
  // useEffect(() => {
  //   console.log('🎯 useMeetingSuggestions - timer effect:', { isListening });
  //   if (isListening) {
  //     console.log('⏰ Setting up suggestion timer (6s interval)');
  //     // Set up timer that generates new suggestions every 6 seconds
  //     timerRef.current = setInterval(() => {
  //       console.log('⏰ Timer triggered - generating suggestion...');
  //       generateSuggestionRef.current?.();
  //     }, 6000); // 6 seconds
  //   } else {
  //     console.log('⏰ Clearing suggestion timer');
  //     // Clear timer when not listening
  //     if (timerRef.current) {
  //       clearInterval(timerRef.current);
  //       timerRef.current = null;
  //     }
  //   }

  //   return () => {
  //     if (timerRef.current) {
  //       clearInterval(timerRef.current);
  //       timerRef.current = null;
  //     }
  //   };
  // }, [isListening]);

  // DISABLED: No automatic generation - only manual
  // useEffect(() => {
  //   console.log('🎯 useMeetingSuggestions - checking conditions:', {
  //     isListening,
  //     transcriptionLength: transcription.trim().length,
  //     hasCurrentSuggestion: !!currentSuggestion,
  //     isLoading,
  //     isManualGeneration,
  //     hasGeneratedFirst,
  //     transcription: transcription.substring(0, 100) + '...'
  //   });
  //   
  //   if (isListening && transcription.trim() && !currentSuggestion && !isLoading && !isManualGeneration && !hasGeneratedFirst) {
  //     console.log('🤖 Generating first suggestion automatically...');
  //     setHasGeneratedFirst(true);
  //     generateSuggestionRef.current?.();
  //   }
  // }, [isListening, transcription, currentSuggestion, isLoading, isManualGeneration, hasGeneratedFirst]);

  // Clear suggestions only when transcription is empty (not when stopping listening)
  useEffect(() => {
    // Only clear if transcription is empty (preserve data when stopping recording)
    if (!transcription.trim()) {
      setSuggestions([]);
      setCurrentSuggestion(null);
      setUsedTitles([]);
      usedTitlesRef.current = [];
      setError(null);
      setHasGeneratedFirst(false);
    }
  }, [transcription]);

  // Get next suggestion from preloaded queue or wait for background generation. No-op when no active session.
  const getNextSuggestion = useCallback(async () => {
    if (getCurrentSessionId?.() == null) return;
    if (preloadedSuggestionsRef.current.length > 0) {
      const next = preloadedSuggestionsRef.current.shift()!;
      console.log('📦 Getting next suggestion from queue');
      setCurrentSuggestion(next);
      setSuggestions(prev => [next, ...prev]);
      
      // Start background generation for next suggestion
      if (!isBackgroundLoadingRef.current && !backgroundPromiseRef.current) {
        backgroundPromiseRef.current = generateSuggestionBackground();
      }
      return;
    }

    // If background generation is in progress, wait for it
    if (backgroundPromiseRef.current) {
      console.log('⏳ Waiting for background suggestion...');
      setIsLoading(true);
      try {
        const suggestion = await backgroundPromiseRef.current;
        if (suggestion) {
          const index = preloadedSuggestionsRef.current.findIndex(s => s.id === suggestion.id);
          if (index !== -1) {
            preloadedSuggestionsRef.current.splice(index, 1);
          }
          setCurrentSuggestion(suggestion);
          setSuggestions(prev => [suggestion, ...prev]);
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          // Session ended, request was cancelled
        } else {
          console.error('❌ Error getting background suggestion:', err);
        }
      } finally {
        setIsLoading(false);
      }
      if (!isBackgroundLoadingRef.current) {
        backgroundPromiseRef.current = generateSuggestionBackground();
      }
      return;
    }

    await generateSuggestion(true);
  }, [generateSuggestion, generateSuggestionBackground, getCurrentSessionId]);

  // Timer to generate suggestions every 10 seconds while one is displayed. Only runs when session is active.
  useEffect(() => {
    if (currentSuggestion && !isLoading && (getCurrentSessionId?.() ?? null)) {
      if (backgroundTimerRef.current) {
        clearInterval(backgroundTimerRef.current);
      }
      if (!isBackgroundLoadingRef.current && !backgroundPromiseRef.current) {
        backgroundPromiseRef.current = generateSuggestionBackground();
      }
      backgroundTimerRef.current = setInterval(() => {
        if (getCurrentSessionId?.() == null) return;
        if (!isBackgroundLoadingRef.current && !backgroundPromiseRef.current) {
          backgroundPromiseRef.current = generateSuggestionBackground();
        }
      }, 10000);
    } else {
      if (backgroundTimerRef.current) {
        clearInterval(backgroundTimerRef.current);
        backgroundTimerRef.current = null;
      }
    }

    return () => {
      if (backgroundTimerRef.current) {
        clearInterval(backgroundTimerRef.current);
        backgroundTimerRef.current = null;
      }
    };
  }, [currentSuggestion, isLoading, generateSuggestionBackground, getCurrentSessionId]);

  const removeSuggestion = useCallback((suggestionId: string) => {
    setSuggestions(prev => prev.filter(s => s.id !== suggestionId));
    // Also remove from preloaded queue if present
    preloadedSuggestionsRef.current = preloadedSuggestionsRef.current.filter(s => s.id !== suggestionId);
  }, []);

  const clearCurrentSuggestion = useCallback(() => {
    setCurrentSuggestion(null);
  }, []);

  // Cancel in-flight suggestion requests and clear preloaded queue (call when session ends).
  const clearPreloadedQueue = useCallback(() => {
    suggestionAbortControllerRef.current.abort();
    suggestionAbortControllerRef.current = new AbortController();
    preloadedSuggestionsRef.current = [];
    usedTitlesRef.current = [];
    setUsedTitles([]);
    backgroundPromiseRef.current = null;
    isBackgroundLoadingRef.current = false;
  }, []);

  return {
    currentSuggestion,
    suggestions,
    isLoading,
    error,
    generateSuggestion,
    getNextSuggestion,
    removeSuggestion,
    clearCurrentSuggestion,
    clearPreloadedQueue,
    usedTitles,
    setUsedTitles,
  };
};
