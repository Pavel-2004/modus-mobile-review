import OnboardingContainer from "@/components/onboarding/Onboardingcontainer";
import PostSignupFlow from "@/components/PostSignupFlow";
import { useAuthContext } from "@/contexts/AuthContext";
import AsyncStorage from "@react-native-async-storage/async-storage";
import React from "react";

export default function AuthWrapper({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading, sessionExpired } = useAuthContext();
  const [hasSeenOnboarding, setHasSeenOnboarding] = React.useState<boolean | null>(null);
  const [authMode, setAuthMode] = React.useState<'login' | 'signup' | null>(null);

  React.useEffect(() => {
    const checkOnboarding = async () => {
      const hasSeen = await AsyncStorage.getItem('hasSeenOnboarding');
      const mode = await AsyncStorage.getItem('authMode');
      setHasSeenOnboarding(hasSeen === 'true');
      setAuthMode(mode as 'login' | 'signup' | null);
      console.log('[AUTH MODE FROM AUTH WRAPPER]', authMode);
      console.log('[HAS SEEN ONBOARDING FROM AUTH WRAPPER]', hasSeen);
    };
    checkOnboarding();
  }, []);

  if (!isAuthenticated) {
    if (sessionExpired) {
      return <OnboardingContainer initialStep={2} hasSeenOnboarding showAuthImmediately="login" />;
    }
    if (hasSeenOnboarding && authMode) {
      return <OnboardingContainer initialStep={2} hasSeenOnboarding />;
    }
    return hasSeenOnboarding ? <OnboardingContainer initialStep={2} hasSeenOnboarding /> : <OnboardingContainer />;
  }
  return <PostSignupFlow>{children}</PostSignupFlow>;
}
