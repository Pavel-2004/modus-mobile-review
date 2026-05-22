import { PastMeetingListItem } from '@/api/meetingApi';
import { audioRecordingService } from '@/services/audioRecordingServicePlatform';
import { deactivateKeepAwake } from 'expo-keep-awake';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';

interface MeetingContextValue {
  isListening: boolean;
  setIsListening: (listening: boolean) => void;
  isPaused: boolean;
  setIsPaused: (paused: boolean) => void;
  meetingStartTime: number | null;
  setMeetingStartTime: (time: number | null) => void;
  meetingDuration: string;
  totalPausedTime: number;
  pausedAt: number | null;
  activeMeeting: PastMeetingListItem | null;
  setActiveMeeting: (meeting: PastMeetingListItem | null) => void;
  showMeetingView: boolean;
  setShowMeetingView: (show: boolean) => void;
  isInitialized: boolean;
  setIsInitialized: (initialized: boolean) => void;
  isLoadingMeetingFromHistory: boolean;
  setIsLoadingMeetingFromHistory: (loading: boolean) => void;
  isTransitioning: boolean;
  setIsTransitioning: (transitioning: boolean) => void;
  initializeAudioService: () => Promise<void>;
  audioError: string;
  setAudioError: (error: string) => void;
}

const MeetingContext = createContext<MeetingContextValue | undefined>(undefined);

export const MeetingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isListening, setIsListening] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [meetingStartTime, setMeetingStartTime] = useState<number | null>(null);
  const [meetingDuration, setMeetingDuration] = useState('0.00');
  const [activeMeeting, setActiveMeeting] = useState<PastMeetingListItem | null>(null);
  const [showMeetingView, setShowMeetingView] = useState(false);
  const [isInitialized, setIsInitialized] = useState<boolean>(false);
  const [audioError, setAudioError] = useState<string>('');
  const [isLoadingMeetingFromHistory, setIsLoadingMeetingFromHistory] = useState<boolean>(false);
  const [isTransitioning, setIsTransitioning] = useState<boolean>(false);
  
  // HANDLING PAUSED TIME
  const [pausedAt, setPausedAt] = useState<number | null>(null);
  const [totalPausedTime, setTotalPausedTime] = useState<number>(0);

  // Only reset timer after stable stop (resume briefly triggers stop; ignore until really stopped)
  const resetTimerTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const STOPPED_DEBOUNCE_MS = 400;

  const initializeAudioService = async () => {
    try {
      setAudioError('');
      setIsTransitioning(true);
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
      console.log('🔄 Initializing app connection');
      // Try to initialize app connection but don't block initialization
      try {
        await audioRecordingService.initializeAppConnection();
      } catch (error) {
        // Don't throw error, just continue
      }
      console.log('✅ App connection initialized');
      setIsInitialized(true);
      setIsTransitioning(false);
    } catch (error) {
      setAudioError(error instanceof Error ? error.message : 'Unknown error');
      console.log('⚠️ Audio service initialization failed, but continuing...');
      // Still mark as initialized so the app can work without server connection
      setIsInitialized(true);
      setIsTransitioning(false);
    }
  };


  // Track paused time
  useEffect(() => {
    if (isPaused && !pausedAt) {
      // MEETING PAUSED
      console.log('⏸️ Meeting paused at:', new Date().toISOString());
      setPausedAt(Date.now());
    } else if (!isPaused && pausedAt) {
      // MEETING RESUMED
      const pauseDuration = Date.now() - pausedAt;
      console.log('▶️ Meeting resumed, was paused for:', pauseDuration, 'ms');
      setTotalPausedTime(prev => prev + pauseDuration);
      setPausedAt(null);
    }
  }, [isPaused, pausedAt]);

  // Update duration every second when meeting is active
  useEffect(() => {
    if (!meetingStartTime || !isListening) {
      return;
    }

    const updateDuration = () => {
      // CALCULATE ELAPSED TIME EXCLUDING PAUSED TIME
      let elapsed = Date.now() - meetingStartTime - totalPausedTime;
      
      // IF MEETING IS PAUSED, ALSO SUBTRACT THE TIME FROM WHEN IT WAS PAUSED
      if (isPaused && pausedAt) {
        elapsed -= (Date.now() - pausedAt);
      }

      const minutes = Math.floor(elapsed / 60000);
      const seconds = Math.floor((elapsed % 60000) / 1000);
      
      // FORMAT: "0.25" INSTEAD OF "00:25"
      setMeetingDuration(
        `${minutes}.${seconds.toString().padStart(2, '0')}`
      );
    };

    updateDuration();
    const intervalId = setInterval(updateDuration, 1000);

    return () => clearInterval(intervalId);
  }, [meetingStartTime, isListening, isPaused, totalPausedTime, pausedAt]);

  // Reset duration only when meeting is stably stopped (resume triggers stop briefly; debounce avoids reset)
  useEffect(() => {
    if (!isListening && !isPaused) {
      resetTimerTimeoutRef.current = setTimeout(() => {
        resetTimerTimeoutRef.current = null;
        console.log('🛑 Meeting stopped, resetting all timers');
        setMeetingDuration('0.00');
        setMeetingStartTime(null);
        setPausedAt(null);
        setTotalPausedTime(0);
      }, STOPPED_DEBOUNCE_MS);
      return () => {
        if (resetTimerTimeoutRef.current) {
          clearTimeout(resetTimerTimeoutRef.current);
          resetTimerTimeoutRef.current = null;
        }
      };
    } else {
      if (resetTimerTimeoutRef.current) {
        clearTimeout(resetTimerTimeoutRef.current);
        resetTimerTimeoutRef.current = null;
      }
    }
  }, [isListening, isPaused]);

  // Start timer when meeting begins
  useEffect(() => {
    if (isListening && !meetingStartTime) {
      const now = Date.now();
      console.log('🎬 Meeting started at:', new Date(now).toISOString());
      setMeetingStartTime(now);
      setTotalPausedTime(0); // Reset accumulated pause time
      setPausedAt(null);
    }
  }, [isListening, meetingStartTime]);

  const value: MeetingContextValue = {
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
  };

  return (
    <MeetingContext.Provider value={value}>
      {children}
    </MeetingContext.Provider>
  );
};

export const useMeeting = (): MeetingContextValue => {
  const context = useContext(MeetingContext);
  if (!context) {
    throw new Error('useMeeting must be used within a MeetingProvider');
  }
  return context;
};

