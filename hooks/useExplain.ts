import { useSettings } from '@/contexts/SettingsContext';
import { useCallback, useState } from 'react';
import { ExplainResponse, meetingApi } from '../api/meetingApi';

interface TranscriptLike {
  speaker?: number;
  text: string;
  timestamp?: string;
}

interface UseExplainProps {
  transcription: string;
  transcripts?: TranscriptLike[];
  contextId?: string;
  lookback?: number;
}

export const useExplain = ({ transcription, transcripts = [], contextId, lookback = 5 }: UseExplainProps) => {
  const { uiLanguage } = useSettings();
  const [explainData, setExplainData] = useState<ExplainResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const performExplain = useCallback(async () => {
    if (!transcription.trim()) {
      setError('No transcription available for explanation');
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
        setError('No transcription available for explanation');
        setIsLoading(false);
        return;
      }

      const result = await meetingApi.explain({
        transcripts: payload,
        lookback,
        contextId,
      });

      setExplainData(result);
    } catch (err) {
      console.error('Error performing explanation:', err);
      setError(err instanceof Error ? err.message : 'Failed to explain transcription');
    } finally {
      setIsLoading(false);
    }
  }, [transcription, contextId, lookback, transcripts, uiLanguage]);

  const clearExplain = useCallback(() => {
    setExplainData(null);
    setError(null);
  }, []);

  return {
    explainData,
    isLoading,
    error,
    performExplain,
    clearExplain,
  };
};
