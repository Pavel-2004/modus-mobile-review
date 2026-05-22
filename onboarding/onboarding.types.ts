import { ONBOARDING_FLOW } from "@/onboarding/onboarding.config";
import type { Href } from 'expo-router';

export type TargetRect = {
    x: number;
    y: number;
    width: number;
    height: number;
  };

export type OnboardingStepId = (typeof ONBOARDING_FLOW)[number]['id'];
export type OnboardingScreen = (typeof ONBOARDING_FLOW)[number]['screen'];
export type OnboardingTab = 'transcript' | 'suggestions' | 'factCheck' | 'explain' | null;
export type OnboardingLink = Href | null;
