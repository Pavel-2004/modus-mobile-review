import { useMeeting } from '@/contexts/MeetingContext';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Image, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
interface MeetingBannerProps {
  onPress?: () => void; // Optional custom onPress handler
  showOnlyWhenNotInMeetingView?: boolean; // Only show when user has left meeting view
  onPauseResume?: () => void; // Handler for pause/resume button
  onStop?: () => void; // Handler for stop button
}

export const MeetingBanner: React.FC<MeetingBannerProps> = ({ 
  onPress, 
  showOnlyWhenNotInMeetingView = false,
  onPauseResume,
  onStop,
}) => {
  const { isListening, isPaused, meetingDuration, showMeetingView } = useMeeting();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  // Show when listening OR paused (don't hide when paused)
  if (!isListening && !isPaused) {
    return null;
  }

  // If showOnlyWhenNotInMeetingView is true, only show when NOT in meeting view (showMeetingView is false)
  if (showOnlyWhenNotInMeetingView && showMeetingView) {
    return null;
  }

  const handlePress = () => {
    if (onPress) {
      // Use custom handler if provided
      onPress();
    } else {
      // Default behavior: navigate to home tab
      router.push('/(tabs)/');
    }
  };

  return (
    <View style={[styles.banner, { paddingTop: insets.top + 8 }]}>
      {/* Single Row: Logo with Timer + Control Buttons */}
      <View style={styles.singleRow}>
        {/* Left side: Logo with Timer and Status below */}
        <View style={styles.logoWithTimer}>
          <Image 
            source={require('@/assets/images/logo.png')}
            style={styles.headerLogo}
            resizeMode="contain"
          />
          <View style={styles.timerStatusRow}>
            <AppText style={styles.timerText}>{meetingDuration}</AppText>
            <AppText style={[styles.statusText, isPaused ? styles.statusPaused : styles.statusActive]}>
              {isPaused ? 'Meeting Paused' : 'Meeting in Progress'}
            </AppText>
          </View>
        </View>
        
        {/* Right side: Back Button + Control Buttons */}
        {(isListening || isPaused) && onPauseResume && onStop && (
          <View style={styles.controlsRow}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={handlePress}
            >
              <Ionicons name="chevron-back" size={16} color="#ffffff" />
              <AppText style={styles.backButtonText}>back</AppText>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={styles.pauseResumeIconButton}
              onPress={onPauseResume}
            >
              <Ionicons
                name={isPaused ? 'play' : 'pause'}
                size={18}
                color="#FFFFFF"
              />
            </TouchableOpacity>
            
            <TouchableOpacity
              style={styles.stopIconButton}
              onPress={onStop}
            >
              <Ionicons name="stop" size={16} color="#EF4444" />
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    backgroundColor: 'rgba(26, 27, 29, 0.95)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.12)',
    paddingBottom: 12,
    paddingHorizontal: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  singleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    minHeight: 48, // Same height as buttons
  },
  logoWithTimer: {
    alignItems: 'flex-start',
    justifyContent: 'center',
    height: 48, // Match button height
  },
  headerLogo: {
    width: 100,
    height: 32,
  },
  timerStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  timerText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  statusText: {
    fontSize: 11,
    fontWeight: '500',
  },
  statusActive: {
    color: '#22c55e', // Green for active
  },
  statusPaused: {
    color: '#fbbf24', // Yellow for paused
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 48, // Fixed height to match logo section
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    height: 36,
  },
  backButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  pauseResumeIconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopIconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

