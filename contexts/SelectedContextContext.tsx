import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';

interface SelectedContextContextValue {
  selectedContextId: string | null;
  setSelectedContextId: (contextId: string | null) => void;
  isLoaded: boolean;
}

const SelectedContextContext = createContext<SelectedContextContextValue | undefined>(undefined);

interface SelectedContextProviderProps {
  children: ReactNode;
}

const SELECTED_CONTEXT_STORAGE_KEY = 'selectedContextId';

export function SelectedContextProvider({ children }: SelectedContextProviderProps) {
  const [selectedContextId, setSelectedContextIdState] = useState<string | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  // Load persisted context ID on mount (for app restarts)
  useEffect(() => {
    const loadPersistedContext = async () => {
      try {
        const stored = await AsyncStorage.getItem(SELECTED_CONTEXT_STORAGE_KEY);
        if (stored) {
          setSelectedContextIdState(stored);
        }
      } catch (error) {
        console.warn('Failed to load persisted selected context:', error);
      } finally {
        setIsLoaded(true);
      }
    };

    loadPersistedContext();
  }, []);

  // Persist to AsyncStorage in the background (doesn't block UI updates)
  const setSelectedContextId = useCallback((contextId: string | null) => {
    // Update state immediately (synchronous, works everywhere)
    setSelectedContextIdState(contextId);
    
    // Persist to AsyncStorage in background (for app restarts only)
    AsyncStorage.setItem(SELECTED_CONTEXT_STORAGE_KEY, contextId || '')
      .catch((error) => {
        console.warn('Failed to persist selected context (non-critical):', error);
      });
  }, []);

  return (
    <SelectedContextContext.Provider
      value={{
        selectedContextId,
        setSelectedContextId,
        isLoaded,
      }}
    >
      {children}
    </SelectedContextContext.Provider>
  );
}

export function useSelectedContext(): SelectedContextContextValue {
  const context = useContext(SelectedContextContext);
  if (context === undefined) {
    throw new Error('useSelectedContext must be used within a SelectedContextProvider');
  }
  return context;
}

