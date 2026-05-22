import { Platform, NativeModules } from 'react-native';

interface AudioRecordingModuleType {
  startForegroundService: () => void;
  stopForegroundService: () => void;
  isServiceRunning: () => boolean;
}

// Get the native module (only available on Android)
const AudioRecordingModule: AudioRecordingModuleType | null = 
  Platform.OS === 'android' && NativeModules.AudioRecordingModule
    ? NativeModules.AudioRecordingModule
    : null;

class AudioForegroundService {
  /**
   * Start the foreground service (Android only)
   * This will show a persistent notification while recording
   */
  async start(): Promise<void> {
    if (Platform.OS === 'android' && AudioRecordingModule) {
      try {
        console.log('🔔 Starting foreground service...');
        await AudioRecordingModule.startForegroundService();
        console.log('✅ Foreground service started');
      } catch (error) {
        console.error('❌ Failed to start foreground service:', error);
        throw error;
      }
    } else if (Platform.OS === 'ios') {
      // iOS doesn't need a foreground service, just proper audio session configuration
      console.log('📱 iOS: Background audio enabled via audio session');
    }
  }

  /**
   * Stop the foreground service (Android only)
   */
  async stop(): Promise<void> {
    if (Platform.OS === 'android' && AudioRecordingModule) {
      try {
        console.log('🛑 Stopping foreground service...');
        await AudioRecordingModule.stopForegroundService();
        console.log('✅ Foreground service stopped');
      } catch (error) {
        console.error('❌ Failed to stop foreground service:', error);
        throw error;
      }
    }
  }

  /**
   * Check if the service is currently running (Android only)
   */
  isRunning(): boolean {
    if (Platform.OS === 'android' && AudioRecordingModule) {
      try {
        return AudioRecordingModule.isServiceRunning();
      } catch (error) {
        console.error('❌ Failed to check service status:', error);
        return false;
      }
    }
    return false;
  }
}

export const audioForegroundService = new AudioForegroundService();


