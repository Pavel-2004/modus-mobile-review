import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, ReactNode, useContext, useEffect, useState } from 'react';

const MAX_WORD_COUNT_KEY = '@motus_max_word_count';
const DEFAULT_MAX_WORD_COUNT = 50;
const MIN_WORD_COUNT = 10;
const MAX_WORD_COUNT = 200;

interface MaxWordCountContextType {
  maxWordCount: number;
  isLoading: boolean;
  updateMaxWordCount: (newValue: number) => Promise<void>;
  resetMaxWordCount: () => Promise<void>;
  minWordCount: number;
  maxWordCountLimit: number;
  defaultMaxWordCount: number;
}

const MaxWordCountContext = createContext<MaxWordCountContextType | undefined>(undefined);

export function MaxWordCountProvider({ children }: { children: ReactNode }) {
  const [maxWordCount, setMaxWordCount] = useState(DEFAULT_MAX_WORD_COUNT);
  const [isLoading, setIsLoading] = useState(true);

  // Load max word count from storage on mount
  useEffect(() => {
    loadMaxWordCount();
  }, []);

  const loadMaxWordCount = async () => {
    try {
      const stored = await AsyncStorage.getItem(MAX_WORD_COUNT_KEY);
      if (stored) {
        const parsed = parseInt(stored, 10);
        if (!isNaN(parsed) && parsed >= MIN_WORD_COUNT && parsed <= MAX_WORD_COUNT) {
          setMaxWordCount(parsed);
        }
      }
    } catch (error) {
      console.error('Error loading max word count:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const updateMaxWordCount = async (newValue: number) => {
    try {
      // Ensure value is within bounds
      const clampedValue = Math.max(MIN_WORD_COUNT, Math.min(MAX_WORD_COUNT, newValue));
      await AsyncStorage.setItem(MAX_WORD_COUNT_KEY, clampedValue.toString());
      setMaxWordCount(clampedValue);
      console.log('✅ Max word count updated to:', clampedValue);
    } catch (error) {
      console.error('Error saving max word count:', error);
    }
  };

  const resetMaxWordCount = async () => {
    await updateMaxWordCount(DEFAULT_MAX_WORD_COUNT);
  };

  return (
    <MaxWordCountContext.Provider
      value={{
        maxWordCount,
        isLoading,
        updateMaxWordCount,
        resetMaxWordCount,
        minWordCount: MIN_WORD_COUNT,
        maxWordCountLimit: MAX_WORD_COUNT,
        defaultMaxWordCount: DEFAULT_MAX_WORD_COUNT,
      }}
    >
      {children}
    </MaxWordCountContext.Provider>
  );
}

export function useMaxWordCount() {
  const context = useContext(MaxWordCountContext);
  if (context === undefined) {
    throw new Error('useMaxWordCount must be used within a MaxWordCountProvider');
  }
  return context;
}

