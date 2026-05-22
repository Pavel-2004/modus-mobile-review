import React, { createContext, ReactNode, useContext, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { PersonalityActions, PersonalityState, usePersonality } from '../hooks/usePersonality';

interface PersonalityContextType extends PersonalityState, PersonalityActions {}

const PersonalityContext = createContext<PersonalityContextType | undefined>(undefined);

interface PersonalityProviderProps {
  children: ReactNode;
}

export function PersonalityProvider({ children }: PersonalityProviderProps) {
  const personality = usePersonality();
  const { isInitialized, user } = useAuth();
  
  useEffect(() => {
    // load personality profile after auth is initialized (pass email to avoid race with ref)
    if (isInitialized && user?.email) {
      personality.loadProfile(user.email);
      personality.checkTestCompletion();
    }
  }, [isInitialized, user]);
  
  return (
    <PersonalityContext.Provider value={personality}>
      {children}
    </PersonalityContext.Provider>
  );
}

export function usePersonalityContext(): PersonalityContextType {
  const context = useContext(PersonalityContext);
  if (context === undefined) {
    throw new Error('usePersonalityContext must be used within a PersonalityProvider');
  }
  return context;
}