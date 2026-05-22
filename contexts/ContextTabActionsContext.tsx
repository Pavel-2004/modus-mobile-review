import React, { createContext, useCallback, useContext, useMemo, useRef } from 'react';

type ContextTabActionsContextType = {
  registerOpenAddContext: (handler: (() => void) | null) => void;
  triggerOpenAddContext: () => void;
};

const ContextTabActionsContext = createContext<ContextTabActionsContextType | null>(null);

export function ContextTabActionsProvider({ children }: { children: React.ReactNode }) {
  const handlerRef = useRef<(() => void) | null>(null);

  const registerOpenAddContext = useCallback((handler: (() => void) | null) => {
    handlerRef.current = handler;
  }, []);

  const triggerOpenAddContext = useCallback(() => {
    handlerRef.current?.();
  }, []);

  const value = useMemo(
    () => ({ registerOpenAddContext, triggerOpenAddContext }),
    [registerOpenAddContext, triggerOpenAddContext],
  );

  return (
    <ContextTabActionsContext.Provider value={value}>{children}</ContextTabActionsContext.Provider>
  );
}

export function useContextTabActions(): ContextTabActionsContextType {
  const ctx = useContext(ContextTabActionsContext);
  if (!ctx) {
    throw new Error('useContextTabActions must be used within ContextTabActionsProvider');
  }
  return ctx;
}
