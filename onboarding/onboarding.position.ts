import type { TargetRect } from '@/onboarding/onboarding.types';
import { Dimensions } from 'react-native';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

// Safe area margins
const SAFE_AREA_BOTTOM = 100; // Extra space for home indicator
const SAFE_AREA_TOP = 60;

// Fixed positions for tooltips
export const getTooltipPosition = (rect: TargetRect) => {
  const elementCenter = rect.y + rect.height / 2;
  const screenCenter = SCREEN_HEIGHT / 2;
  
  // If element is in upper half, show tooltip at bottom
  // If element is in lower half, show tooltip at top
  const showAtBottom = elementCenter < screenCenter;
  
  if (showAtBottom) {
    return {
      position: 'bottom' as const,
      top: undefined,
      bottom: SAFE_AREA_BOTTOM,
    };
  }
  
  return {
    position: 'top' as const,
    top: SAFE_AREA_TOP,
    bottom: undefined,
  };
};

// Legacy exports for backwards compatibility
export const arrowPos = (rect: TargetRect) => ({
  top: rect.y + rect.height - 6,
  left: rect.x + rect.width / 2 - 10,
});

export const tooltipPos = (rect: TargetRect) => ({
  top: rect.y + rect.height + 20,
  left: 16,
  right: 16,
});

export const getSmartTooltipPosition = getTooltipPosition;
export const getSmartArrowPosition = (rect: TargetRect, position: 'above' | 'below') => ({
  top: 0,
  left: 0,
});
