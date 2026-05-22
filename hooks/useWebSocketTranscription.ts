import { websocketService } from '@/services/websocketService';
import { useEffect, useRef, useState } from 'react';

// FIXED: Updated interface to match component needs
export interface UseWebSocketTranscriptionReturn {
  isConnected: boolean;
  isTranscribing: boolean;
  transcript: string;

  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  startTranscription: (options?: { speakersExpected?: number }) => void;
  stopTranscription: () => void;
  sendAudioData: (audioData: Uint8Array) => void;
  clearTranscript: () => void;
}

export function useWebSocketTranscription(): UseWebSocketTranscriptionReturn {
  const [isConnected, setIsConnected] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcript, setTranscript] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);

  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    // Set up event handlers
    websocketService.onOpen = () => {
      setIsConnected(true);
      setError(null);
    };

    websocketService.onClose = () => {
      setIsConnected(false);
      setIsTranscribing(false);
      setSessionId(null);
    };

    websocketService.onError = (error) => {
      setError('WebSocket connection error');
      setIsConnected(false);
      setIsTranscribing(false);
    };



    websocketService.onFinalTranscript = (transcriptData) => {
      setTranscript(prev => {
        const newTranscript = prev + (prev ? ' ' : '') + `${transcriptData.speaker}: ${transcriptData.text}`;
        return newTranscript;
      });

    };

    websocketService.onSessionOpened = (id: string) => {
      setSessionId(id);
      setIsTranscribing(true);
      setError(null);
    };

    websocketService.onSessionClosed = () => {
      setIsTranscribing(false);
      setSessionId(null);
    };

    // Auto-connect on mount
    connect();

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      websocketService.disconnect();
    };
  }, []);

  const connect = async (): Promise<void> => {
    try {
      setError(null);
      await websocketService.connect();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect');
      throw err;
    }
  };

  const disconnect = (): void => {
    websocketService.disconnect();
  };

  const startTranscription = (options?: { speakersExpected?: number }): void => {
    if (!isConnected) {
      setError('Not connected to server');
      return;
    }

    setError(null);
    websocketService.startTranscription(options);
  };

  const stopTranscription = (): void => {
    websocketService.stopTranscription();
  };

  // FIXED: Accept Uint8Array for binary audio data
  const sendAudioData = (audioData: Uint8Array): void => {
    if (!isConnected) {
      console.log('❌ Audio data not sent - not connected');
      return;
    }

    websocketService.sendAudioData(audioData);
  };

  const clearTranscript = (): void => {
    setTranscript('');

    setError(null);
  };

  return {
    isConnected,
    isTranscribing,
    transcript,

    error,
    connect,
    disconnect,
    startTranscription,
    stopTranscription,
    sendAudioData,
    clearTranscript,
  };
}