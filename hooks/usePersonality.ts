import { showAppAlert } from '@/components/ui/AppAlert';
import { i18n } from '@/config/i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useRef, useState } from 'react';
import type {
  BRSResult,
  PersonalityProfile,
  SSVSResult,
  TIPIResult
} from '../api';
import { personalityTestApi, syncModusApi } from '../api';
import { useAuth } from './useAuth';

export interface StartPersonalityProfileGenerationOptions {
  /** Called when the user taps Skip on the failure alert (same as leaving the flow). */
  onSkipAfterFailure?: () => void;
}

export interface PersonalityState {
  // Profile state
  profile: PersonalityProfile | null;
  isProfileLoading: boolean;
  hasProfile: boolean;
  /** True while POST /personalityProfile/responseGuide (and retries) is in flight — survives leaving the assessment screen. */
  isGeneratingProfile: boolean;
  
  // Test completion state
  hasCompletedTIPI: boolean;
  hasCompletedSSVS: boolean;
  hasCompletedBRS: boolean;
  hasCompletedAllTests: boolean;
  
  // Test results
  tipiResult: TIPIResult | null;
  ssvsResult: SSVSResult | null;
  brsResult: BRSResult | null;

  tipiDraft: Record<number, number> | null;
  ssvsDraft: Record<number, number> | null;
  brsDraft: Record<number, number> | null;
}

export interface PersonalityActions {
  /** Load profile. Pass email when available to avoid race with auth state (e.g. right after login). */
  loadProfile: (overrideEmail?: string) => Promise<PersonalityProfile | null>;
  checkTestCompletion: () => Promise<void>;
  clearProfile: () => void;
  getPromptForMood: (mood: string) => Promise<string | null>;
  setProfile: (profile: PersonalityProfile | null) => void;
  setTipiResult: (result: TIPIResult | null) => void;
  setSSVSResult: (result: SSVSResult | null) => void;
  setBRSResult: (result: BRSResult | null) => void;

  setTipiDraft: (draft: Record<number, number>) => void;
  clearTipiDraft: () => void;
  setSSVSDraft: (draft: Record<number, number>) => void;
  clearSSVSDraft: () => void;
  setBRSDraft: (draft: Record<number, number>) => void;
  clearBRSDraft: () => void;

  /**
   * Starts profile generation without tying it to a mounted screen; completes in JS while the app runs.
   * Safe to call when the user navigates away during the generating UI.
   */
  startPersonalityProfileGeneration: (options?: StartPersonalityProfileGenerationOptions) => void;
}

export function usePersonality(): PersonalityState & PersonalityActions {
  const [profile, setProfile] = useState<PersonalityProfile | null>(null);
  const [isProfileLoading, setIsProfileLoading] = useState(false);
  const [hasProfile, setHasProfile] = useState(false);
  const [isGeneratingProfile, setIsGeneratingProfile] = useState(false);
  
  const [tipiResult, setTipiResult] = useState<TIPIResult | null>(null);
  const [ssvsResult, setSSVSResult] = useState<SSVSResult | null>(null);
  const [brsResult, setBRSResult] = useState<BRSResult | null>(null);
  
  const [hasCompletedTIPI, setHasCompletedTIPI] = useState(false);
  const [hasCompletedSSVS, setHasCompletedSSVS] = useState(false);
  const [hasCompletedBRS, setHasCompletedBRS] = useState(false);
  const [hasCompletedAllTests, setHasCompletedAllTests] = useState(false);

  const [tipiDraft, setTipiDraft] = useState<Record<number, number> | null>(null);
  const [ssvsDraft, setSSVSDraft] = useState<Record<number, number> | null>(null);
  const [brsDraft, setBRSDraft] = useState<Record<number, number> | null>(null);

  const { user } = useAuth();
  const userRef = useRef(user);
  userRef.current = user;

  const generationInFlightRef = useRef(false);
  const startPersonalityProfileGenerationRef = useRef<
    ((options?: StartPersonalityProfileGenerationOptions) => void) | null
  >(null);

  // Load personality profile. Use overrideEmail when caller has it (avoids race after login); else use ref.
  const loadProfile = useCallback(async (overrideEmail?: string) => {
    const currentEmail = overrideEmail ?? userRef.current?.email;
    try {
      console.log('🔄 Loading profile in usePersonality...');
      console.log('🔄 User email:', currentEmail ?? '(none)');
      setIsProfileLoading(true);
      
      // check if there is a valid motivaToken
      let motivaToken = await AsyncStorage.getItem('motivaToken');
      
      // if there is no token, attempt to sync
      if (!motivaToken) {
        console.log('🔄 No motivaToken found, attempting to sync user...');
        if (!currentEmail) {
          console.log('❌ Cannot sync without user email');
          setProfile(null);
          setHasProfile(false);
          return null;
        }
        
        try {
          await personalityTestApi.auth.syncUser(currentEmail);
          // check if the token was stored correctly
          motivaToken = await AsyncStorage.getItem('motivaToken');
          if (!motivaToken) {
            throw new Error('Failed to store motivaToken');
          }
        } catch (syncError) {
          console.error('❌ Failed to sync and get motivaToken:', syncError);
          setProfile(null);
          setHasProfile(false);
          return null;
        }
      }
      
      const profileData = await personalityTestApi.profile.getProfile();
      if (profileData) {
        setProfile(profileData);
        setHasProfile(true);
        console.log('✅ Profile loaded successfully');
        return profileData;
      } else {
        setProfile(null);
        setHasProfile(false);
        return null;
      }
    } catch (error) {
      console.error('❌ Error loading personality profile:', error);
      setProfile(null);
      setHasProfile(false);
      return null;
    } finally {
      setIsProfileLoading(false);
    }
  }, []);

  // Check test completion status
  const checkTestCompletion = useCallback(async () => {
    try {
      const [tipi, ssvs, brs] = await Promise.all([
        personalityTestApi.tipi.getResults(),
        personalityTestApi.ssvs.getResults(),
        personalityTestApi.brs.getResults(),
      ]);
      
      setTipiResult(tipi);
      setSSVSResult(ssvs);
      setBRSResult(brs);
      
      setHasCompletedTIPI(!!tipi);
      setHasCompletedSSVS(!!ssvs);
      setHasCompletedBRS(!!brs);
      setHasCompletedAllTests(!!(tipi && ssvs && brs));
      
    } catch (error) {
      console.error('❌ Error checking test completion:', error);
    }
  }, []);

  // Clear profile (for logout or reset)
  const clearProfile = useCallback(() => {
    generationInFlightRef.current = false;
    setIsGeneratingProfile(false);
    setProfile(null);
    setHasProfile(false);
    setTipiResult(null);
    setSSVSResult(null);
    setBRSResult(null);
    setHasCompletedTIPI(false);
    setHasCompletedSSVS(false);
    setHasCompletedBRS(false);
    setHasCompletedAllTests(false);
  }, []);

  // Get prompt for specific mood
  const getPromptForMood = useCallback(async (mood: string): Promise<string | null> => {
    try {
      if (!profile) {
        console.warn('⚠️ No personality profile found, cannot get mood prompt');
        return null;
      }
      
      const prompt = await personalityTestApi.profile.getPromptForMood(mood);
      return prompt;
    } catch (error) {
      console.error('❌ Error getting mood prompt:', error);
      return null;
    }
  }, [profile]);
  const clearTipiDraft = useCallback(() => {
    setTipiDraft(null);
  }, []);

  const clearSSVSDraft = useCallback(() => {
    setSSVSDraft(null);
  }, []);

  const clearBRSDraft = useCallback(() => {
    setBRSDraft(null);
  }, []);

  const startPersonalityProfileGeneration = useCallback(
    (options?: StartPersonalityProfileGenerationOptions) => {
      if (generationInFlightRef.current) {
        return;
      }
      generationInFlightRef.current = true;
      setIsGeneratingProfile(true);

      const skipAfterFailure = options?.onSkipAfterFailure;

      void (async () => {
        const maxAttempts = 3;
        try {
          console.log('🎨 Generating personality profile (background-capable)...');

          let attempts = 0;
          let profileData: PersonalityProfile | null = null;

          while (attempts < maxAttempts && !profileData) {
            try {
              attempts++;
              console.log(`Attempt ${attempts}/${maxAttempts}`);
              profileData =
                await personalityTestApi.profile.createOrRegenerateProfileForResponseGuide();
              break;
            } catch (error) {
              console.warn(`Attempt ${attempts} failed:`, error);
              if (attempts < maxAttempts) {
                await new Promise((resolve) => setTimeout(resolve, 2000));
              }
            }
          }

          if (profileData) {
            console.log('✅ Personality profile generated:', profileData.name);
            setProfile(profileData);
            setHasProfile(true);
            const [syncResult] = await Promise.allSettled([
              syncModusApi.syncUserProfile(profileData),
            ]);
            if (syncResult.status === 'fulfilled') {
              console.log('Profile synced to Modus', syncResult);
            } else {
              console.warn('Profile sync failed, will retry later:', syncResult.reason);
            }
            clearTipiDraft();
            clearSSVSDraft();
            clearBRSDraft();
            await loadProfile();
            return;
          }

          throw new Error('Profile creation returned null');
        } catch (error) {
          console.warn('Profile creation may have completed, checking...', error);

          const existingProfile = await personalityTestApi.profile.getProfile();
          if (existingProfile) {
            setProfile(existingProfile);
            setHasProfile(true);
            clearTipiDraft();
            clearSSVSDraft();
            clearBRSDraft();
            await loadProfile();
            return;
          }

          showAppAlert(
            i18n.t('common.error'),
            i18n.t('personality.failedToCreateProfileShort'),
            [
              {
                text: i18n.t('common.retry'),
                onPress: () => {
                  generationInFlightRef.current = false;
                  startPersonalityProfileGenerationRef.current?.(options);
                },
              },
              {
                text: i18n.t('common.skip'),
                style: 'cancel',
                onPress: () => skipAfterFailure?.(),
              },
            ]
          );
        } finally {
          generationInFlightRef.current = false;
          setIsGeneratingProfile(false);
        }
      })();
    },
    [loadProfile, clearTipiDraft, clearSSVSDraft, clearBRSDraft]
  );

  startPersonalityProfileGenerationRef.current = startPersonalityProfileGeneration;

  return {
    // State
    profile,
    isProfileLoading,
    hasProfile,
    isGeneratingProfile,
    hasCompletedTIPI,
    hasCompletedSSVS,
    hasCompletedBRS,
    hasCompletedAllTests,
    tipiResult,
    ssvsResult,
    brsResult,
    tipiDraft,
    ssvsDraft,
    brsDraft,
    // Actions
    setProfile,
    loadProfile,
    checkTestCompletion,
    clearProfile,
    getPromptForMood,
    setTipiResult,
    setSSVSResult,
    setBRSResult,
    setTipiDraft,
    clearTipiDraft,
    setSSVSDraft,
    clearSSVSDraft,
    setBRSDraft,
    clearBRSDraft,
    startPersonalityProfileGeneration,
  };
}