import { useSettings } from '@/contexts/SettingsContext';
import { useCallback, useState } from 'react';
import { FactCheckResponse, meetingApi } from '../api/meetingApi';

interface TranscriptLike {
  speaker?: number;
  text: string;
  timestamp?: string;
}

interface UseFactCheckProps {
  transcription: string;
  transcripts?: TranscriptLike[];
  contextId?: string;
  lookback?: number;
}

export const useFactCheck = ({ transcription, transcripts = [], contextId, lookback = 4 }: UseFactCheckProps) => {
  const { uiLanguage } = useSettings();
  const [factCheckData, setFactCheckData] = useState<FactCheckResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const performFactCheck = useCallback(async () => {
    if (!transcription.trim()) {
      setError('No transcription available for fact-checking');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const recentTranscripts = transcripts.slice(-lookback).map(item => ({
        speaker: item.speaker,
        text: item.text,
        timestamp: item.timestamp,
      }));

      const payload: Array<string | { speaker?: number; text: string; timestamp?: string }> = [];

      if (transcription.trim()) {
        payload.push(transcription.trim());
      }

      payload.push(...recentTranscripts);

      if (payload.length === 0) {
        setError('No transcription available for fact-checking');
        setIsLoading(false);
        return;
      }

      const result = await meetingApi.factCheck(
        {
          transcripts: payload,
          lookback,
          contextId,
        },
        uiLanguage
      );

      setFactCheckData(result);
    } catch (err) {
      console.error('Error performing fact-check:', err);
      setError(err instanceof Error ? err.message : 'Failed to fact-check transcription');
    } finally {
      setIsLoading(false);
    }
  }, [transcription, contextId, lookback, transcripts, uiLanguage]);

  const clearFactCheck = useCallback(() => {
    setFactCheckData(null);
    setError(null);
  }, []);

  return {
    factCheckData,
    isLoading,
    error,
    performFactCheck,
    clearFactCheck,
  };
};
