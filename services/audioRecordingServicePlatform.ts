// Platform-specific audio recording service
// Android: Uses react-native-audio-record for WAV compatibility
// iOS: Uses expo-av (Expo Go compatible)
import { Platform } from 'react-native';

// Export interfaces from the appropriate service
export type { WebSocketMessage } from './audioRecordingService';

let audioService: any;

if (Platform.OS === 'android') {
  // Android: Use native packages for WAV compatibility
  console.log('🤖 Loading Android audio service with native packages');
  audioService = require('./audioRecordingService').audioRecordingService;
} else {
  // iOS: Use Expo-compatible packages
  console.log('🍎 Loading iOS audio service with Expo packages');
  audioService = require('./audioRecordingServiceExpoIOS').audioRecordingService;
}

export const audioRecordingService = audioService;

