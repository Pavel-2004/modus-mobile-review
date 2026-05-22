import AccountReadyScreen from '@/components/AccountReadyScreen';
import { BillingStatusWelcomeModal } from '@/components/BillingStatusWelcomeModal';
import { useAuthContext } from '@/contexts/AuthContext';
import { ContextTabActionsProvider } from '@/contexts/ContextTabActionsContext';
import { subscriptionApi, type BillingState } from '@/api/subscriptionApi';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

const FIRST_LAUNCH_KEY = '@modus_first_launch';
const BILLING_POPUP_KEY_PREFIX = '@modus_billing_popup_seen_v1';

type WelcomePopupVariant = 'free_trial' | 'subscribe';

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function popupSeenStorageKey(email: string, variant: WelcomePopupVariant): string {
  return `${BILLING_POPUP_KEY_PREFIX}:${normalizeEmail(email)}:${variant}`;
}

interface PostSignupFlowProps {
  children: React.ReactNode;
}

export default function PostSignupFlow({ children }: PostSignupFlowProps) {
  const { isAuthenticated, user } = useAuthContext();
  const [showAccountReady, setShowAccountReady] = useState<boolean>(false);
  const [isChecking, setIsChecking] = useState(true);
  const [welcomePopupVariant, setWelcomePopupVariant] = useState<WelcomePopupVariant | null>(null);
  const [welcomePopupBillingState, setWelcomePopupBillingState] = useState<BillingState | undefined>(
    undefined
  );
  const [welcomePopupTrialEndsAt, setWelcomePopupTrialEndsAt] = useState<string | null>(null);

  useEffect(() => {
    const checkFirstLaunch = async () => {
      try {
        const isFirstLaunch = await AsyncStorage.getItem(FIRST_LAUNCH_KEY);
        console.log('🎯 First launch check:', isFirstLaunch);
        
        // If is 'true', it means that the user just signed up
        if (isFirstLaunch === 'true') {
          setShowAccountReady(true);
        }
      } catch (error) {
        console.error('Error checking first launch:', error);
      } finally {
        setIsChecking(false);
      }
    }; 

    if (isAuthenticated) {
      checkFirstLaunch();
    } else {
      setIsChecking(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    let cancelled = false;

    const checkBillingPopup = async () => {
      const email = user?.email?.trim();
      if (!isAuthenticated || !email) {
        if (!cancelled) setWelcomePopupVariant(null);
        return;
      }

      try {
        const status = await subscriptionApi.getSubscriptionStatus();
        const billingState = status.billingState;

        let nextVariant: WelcomePopupVariant | null = null;
        if (status.isOnFreeTrial || billingState === 'free_trial') {
          nextVariant = 'free_trial';
        } else if (billingState === 'inactive' || billingState === 'no_subscription') {
          nextVariant = 'subscribe';
        }

        if (!nextVariant) {
          if (!cancelled) setWelcomePopupVariant(null);
          return;
        }

        const seenKey = popupSeenStorageKey(email, nextVariant);
        const alreadySeen = await AsyncStorage.getItem(seenKey);

        if (!cancelled) {
          setWelcomePopupBillingState(billingState);
          setWelcomePopupTrialEndsAt(status.trialEndsAt ?? null);
          setWelcomePopupVariant(alreadySeen === 'true' ? null : nextVariant);
        }
      } catch (error) {
        console.error('Error checking billing popup state:', error);
        if (!cancelled) setWelcomePopupVariant(null);
      }
    };

    void checkBillingPopup();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user?.email]);

  const handleGoToDashboard = async () => {
    console.log('Going to dashboard...');
    try {
      setShowAccountReady(false);
    } catch (error) {
      console.error('Error removing first launch flag:', error);
    }
  };

  const handleCloseWelcomePopup = useCallback(async () => {
    const email = user?.email?.trim();
    const variant = welcomePopupVariant;
    if (email && variant) {
      try {
        await AsyncStorage.setItem(popupSeenStorageKey(email, variant), 'true');
      } catch (error) {
        console.error('Error persisting billing popup state:', error);
      }
    }
    setWelcomePopupVariant(null);
  }, [user?.email, welcomePopupVariant]);

  // While checking, don't show anything (or a small loading)
  if (isChecking) {
    return null;
  }

  // If it should show AccountReady
  if (showAccountReady && isAuthenticated) {
    return (
      <AccountReadyScreen 
        name={user?.name}
        onGoToMeeting={handleGoToDashboard}
      />
    );
  }

  // If authenticated, show the main app + global help (docs / support menu)
  if (isAuthenticated) {
    return (
      <ContextTabActionsProvider>
        <View style={{ flex: 1 }}>
          {children}
          <BillingStatusWelcomeModal
            visible={!!welcomePopupVariant}
            variant={welcomePopupVariant}
            billingState={welcomePopupBillingState}
            trialEndsAt={welcomePopupTrialEndsAt}
            onClose={() => void handleCloseWelcomePopup()}
          />
        </View>
      </ContextTabActionsProvider>
    );
  }

  // This case should not happen because AuthWrapper handles unauthenticated users
  return null;
}
