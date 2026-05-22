import { WS_BASE_URL } from '@/api/websocketApi';
import { Audio } from 'expo-av';
import { AppState } from 'react-native';
import { AudioError, AudioErrorType } from './errors/audioErrors';

export interface WebSocketMessage {
  type: string;
  data?: any;
  [key: string]: unknown;
}

class AudioRecordingService {
  private recording: Audio.Recording | null = null;
  private ws: WebSocket | null = null;
  private isConnected = false;
  private isListening = false;
  private streamingInterval: ReturnType<typeof setInterval> | null = null;
  private monitoringInterval: ReturnType<typeof setInterval> | null = null;
  private keepaliveInterval: ReturnType<typeof setInterval> | null = null;
  private lastSentDuration = 0;
  private lastSentDataSize = 0;
  private sessionActive = false;
  private appStateSubscription: any = null;
  private lastAudioDataTime = 0;
  private audioDataCounter = 0;
  private isStarting = false;
  
  //private readonly WS_URL = 'wss://modus-backend.onrender.com/ws';
  private readonly WS_URL = WS_BASE_URL;
  private readonly STREAMING_INTERVAL = 500; // Send audio every 500ms for better real-time performance

  // Event callbacks
  private onConnectionChange?: (connected: boolean) => void;
  private onListeningChange?: (listening: boolean) => void;
  private onTranscriptUpdate?: (transcript: string) => void;
  private onFinalTranscript?: (transcript: { speaker: number; text: string; confidence: number; timestamp: string }) => void;
  private onSessionOpened?: () => void;
  private onError?: (error: string) => void;
  private onAudioLevel?: (level: number) => void;
  private meteringInterval: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.setupAudio();
    this.setupAppStateListener();
  }

  private emitError(
    type: AudioErrorType,
    message: string,
    recoverable = true
  ) {
    const error: AudioError = { type, message, recoverable }
    console.error('[AUDIO ERROR]', error)
    this.onError?.(JSON.stringify(error))
  }

  // Setup AppState listener to handle background/foreground transitions
  private setupAppStateListener(): void {
    this.appStateSubscription = AppState.addEventListener('change', (nextAppState) => {
      console.log(`📱 [APPSTATE] iOS App state changed to: ${nextAppState}`);
      
      if (nextAppState === 'active') {
        console.log('📱 [APPSTATE] iOS App foregrounded - checking connections...');
        this.stopKeepalive();
        // When app comes back to foreground, ensure everything is still connected
        if (this.isListening && this.ws?.readyState !== WebSocket.OPEN) {
          console.error('❌ [APPSTATE] WebSocket disconnected while in background! Reconnecting...');
          this.reconnectWebSocket();
        }
      } else if (nextAppState === 'background') {
        console.log('📱 [APPSTATE] iOS App backgrounded - starting keepalive pings...');
        this.startKeepalive();
      }
    });
  }

  // Start keepalive pings to prevent iOS from closing WebSocket
  private startKeepalive(): void {
    this.stopKeepalive();
    
    console.log('💓 [KEEPALIVE] Starting WebSocket keepalive pings...');
    this.keepaliveInterval = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          // Send a small keepalive ping
          this.sendMessage({ type: 'ping', timestamp: Date.now() });
          console.log('💓 [KEEPALIVE] Ping sent to keep connection alive');
        } catch (error) {
          console.error('❌ [KEEPALIVE] Failed to send ping:', error);
        }
      } else {
        console.error('⚠️ [KEEPALIVE] WebSocket not open! State:', this.ws?.readyState);
        if (this.isListening) {
          console.log('🔄 [KEEPALIVE] Attempting to reconnect...');
          this.reconnectWebSocket();
        }
      }
    }, 5000); // Ping every 5 seconds in background
  }

  private stopKeepalive(): void {
    if (this.keepaliveInterval) {
      clearInterval(this.keepaliveInterval);
      this.keepaliveInterval = null;
      console.log('💓 [KEEPALIVE] Stopped keepalive pings');
    }
  }

  // Reconnect WebSocket when app returns to foreground
  private async reconnectWebSocket(): Promise<void> {
    try {
      console.log('🔄 [RECONNECT] Reconnecting WebSocket...');
      await this.connectWebSocket();
      await this.waitForConnection();
      
      // Restart session if we were listening
      if (this.isListening) {
        const startMessage = {
          type: 'start',
          timestamp: Date.now()
        };
        this.sendMessage(startMessage);
      }
      
      console.log('✅ [RECONNECT] WebSocket reconnected successfully');
    } catch (error) {
      console.error('❌ [RECONNECT] Failed to reconnect WebSocket:', error);
    }
  }

  // Set event callbacks
  setCallbacks(callbacks: {
    onConnectionChange?: (connected: boolean) => void;
    onListeningChange?: (listening: boolean) => void;
    onTranscriptUpdate?: (transcript: string) => void;
    onFinalTranscript?: (transcript: {
      speaker: number;
      text: string;
      confidence: number;
      timestamp: string;
    }) => void;
    onSessionOpened?: () => void;
    onError?: (error: string) => void;
    onAudioLevel?: (level: number) => void;
  }) {
    this.onConnectionChange = callbacks.onConnectionChange;
    this.onListeningChange = callbacks.onListeningChange;
    this.onTranscriptUpdate = callbacks.onTranscriptUpdate;
    this.onFinalTranscript = callbacks.onFinalTranscript;
    this.onSessionOpened = callbacks.onSessionOpened;
    this.onError = callbacks.onError;
    this.onAudioLevel = callbacks.onAudioLevel;
  }

  private async setupAudio(): Promise<void> {
    try {
      // Request permissions
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') {
        throw new Error('Audio recording permission not granted');
      }

      // Configure audio mode with background support enabled
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
        staysActiveInBackground: true, // ✅ CRITICAL: Enable background audio for iOS
      });
      
      console.log('✅ [iOS] Audio setup completed with background support');
    } catch (error) {
      console.error('❌ [iOS] Failed to setup audio:', error);
      throw error;
    }
  }

  // Reset recording state
  private resetRecordingState(): void {
    this.recording = null;
    this.isListening = false;
    this.lastSentDuration = 0;
    this.lastSentDataSize = 0;
    this.stopRealTimeStreaming();
  }

  // Initialize app connection - call this when app starts
  async initializeAppConnection(): Promise<void> {
    try {
      // First connect to WebSocket
      await this.connectWebSocket();
      
      // Wait for connection to be established
      await this.waitForConnection();
      
      // Always send start message to establish session
      const startMessage = {
        type: 'start',
        timestamp: Date.now()
      };
      this.sendMessage(startMessage);
      
    } catch (error) {
      console.error('❌ [INIT] Failed to initialize app connection:', error);
      // Don't call onError here - let the app continue without server connection
    }
  }

  private async waitForConnection(): Promise<void> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Connection timeout'));
      }, 10000); // 10 second timeout

      const checkConnection = () => {
        if (this.ws?.readyState === WebSocket.OPEN) {
          clearTimeout(timeout);
          resolve();
        } else if (this.ws?.readyState === WebSocket.CLOSED) {
          clearTimeout(timeout);
          reject(new Error('Connection closed'));
        } else {
          setTimeout(checkConnection, 100);
        }
      };
      
      checkConnection();
    });
  }

  private getReadyStateText(readyState: number | undefined): string {
    if (readyState === undefined) return 'UNDEFINED';
    switch (readyState) {
      case WebSocket.CONNECTING: return 'CONNECTING';
      case WebSocket.OPEN: return 'OPEN';
      case WebSocket.CLOSING: return 'CLOSING';
      case WebSocket.CLOSED: return 'CLOSED';
      default: return `UNKNOWN (${readyState})`;
    }
  }

  private async connectWebSocket(): Promise<void> {
    return new Promise(async (resolve, reject) => {
      if (this.ws) {
        this.ws.close();
      }

      try {
        this.ws = new WebSocket(this.WS_URL);
        
        this.ws.onopen = () => {
          this.isConnected = true;
          this.onConnectionChange?.(true);
          resolve();
        };
        
        this.ws.onerror = (error) => {
          console.error('❌ [WS] WebSocket error occurred:', error);
          this.isConnected = false;
          this.onConnectionChange?.(false);
          reject(error);
        };
        
        this.ws.onclose = (event) => {
          this.isConnected = false;
          this.onConnectionChange?.(false);
          
          // Attempt to reconnect if not a normal closure
          if (event.code !== 1000) {
            setTimeout(() => {
              this.initializeAppConnection().catch(console.error);
            }, 2000);
          }
        };

        this.ws.onmessage = (event) => {
          this.handleWebSocketMessage(event);
        };
        
      } catch (error) {
        console.error('❌ [WS] Failed to create WebSocket connection:', error);
        reject(error);
      }
    });
  }

  private handleWebSocketMessage(event: MessageEvent): void {
    try {
      // Check if it's binary data (audio response)
      if (event.data instanceof ArrayBuffer) {
        console.log('📥 [iOS] Received binary audio data:', event.data.byteLength, 'bytes');
        // Handle binary audio response if needed
        return;
      }

      // Handle text messages
      const message = JSON.parse(event.data);
      // AFK is frontend-driven on mobile; ignore any legacy server AFK events.
      if (
        typeof message.type === 'string' &&
        (message.type.startsWith('afk_') || message.type === 'transcript_marker')
      ) {
        return;
      }

      switch (message.type) {
        case 'connection_established':
          break;
        case 'session_opened':
          this.sessionActive = true;
          this.onSessionOpened?.();
          break;
        case 'transcript':
        case 'partial_transcript':
          if (message.text) {
            console.log(`📝 [iOS-WS] Transcript: "${message.text}"`);
            this.onTranscriptUpdate?.(message.text);
          }
          break;
        case 'final_transcript':
          if (message.text && message.speaker !== undefined && message.timestamp) {
            console.log(`✅ [iOS-WS] Final transcript: "${message.text}" (speaker: ${message.speaker})`);
            const detected =
              (typeof message.detectedLanguageCode === 'string' && message.detectedLanguageCode.trim()
                ? message.detectedLanguageCode.trim()
                : null) ||
              (typeof message.detected_language === 'string' && message.detected_language.trim()
                ? String(message.detected_language).trim()
                : null) ||
              (typeof message.languageCode === 'string' && message.languageCode.trim()
                ? String(message.languageCode).trim()
                : null) ||
              (typeof message.language === 'string' && message.language.trim()
                ? String(message.language).trim()
                : null);
            this.onFinalTranscript?.({
              speaker: message.speaker,
              text: message.text,
              confidence: message.confidence || 0.9,
              timestamp: message.timestamp,
              ...(message.afkActive === true ? { afkActive: true as const } : {}),
              ...(detected ? { detectedLanguageCode: detected } : {}),
            });
          }
          break;
        case 'session_established':
          console.log('✅ [iOS-WS] Session established with server');
          break;
        case 'session_closed':
        case 'stopped':
          console.log('🔌 [iOS-WS] Session closed by server');
          break;
        case 'pong':
          console.log('💓 [iOS-WS] Pong received - connection alive in background');
          break;
        case 'error':
          // Suppress "Invalid message format" errors as they're not critical
          if (message.error && message.error.includes('Invalid message format')) {
            console.log('⚠️ [iOS-WS] Suppressed Invalid message format error');
            break;
          }
          console.error('❌ [iOS-WS] Server error:', message.error);
          this.emitError(
            AudioErrorType.WS_DISCONNECTED,
            typeof message.error === 'string' ? message.error : 'Server error. Restart the conversation to try again.',
            false
          );
          break;
        default:
          console.log('📥 [iOS-WS] Unknown message type:', message.type);
      }
    } catch (error) {
      console.error('❌ [iOS-WS] Error parsing WebSocket message:', error);
    }
  }

  private sendMessage(message: WebSocketMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    } else {
      console.error('WebSocket not connected, cannot send message');
    }
  }

  sendSessionJson(payload: Record<string, unknown>): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) {
      console.warn('[iOS-WS] sendSessionJson: socket not open', payload?.type);
      return false;
    }
    try {
      this.ws.send(JSON.stringify(payload));
      return true;
    } catch (e) {
      console.error('[iOS-WS] sendSessionJson failed', e);
      return false;
    }
  }

  // Convert audio URI to Uint8Array for WebSocket transmission
  private async convertUriToAudioData(uri: string): Promise<Uint8Array | null> {
    try {
      // For local file URIs, we need to use a different approach
      if (uri.startsWith('file://')) {
        // Use XMLHttpRequest for local files
        return new Promise((resolve) => {
          const xhr = new XMLHttpRequest();
          xhr.open('GET', uri, true);
          xhr.responseType = 'arraybuffer';
          
          xhr.onload = () => {
            if (xhr.status === 200) {
              const arrayBuffer = xhr.response;
              resolve(new Uint8Array(arrayBuffer));
            } else {
              console.error('Failed to load local file:', xhr.status);
              resolve(null);
            }
          };
          
          xhr.onerror = () => {
            console.error('Error loading local file');
            resolve(null);
          };
          
          xhr.send();
        });
      } else {
        // For remote URIs, use fetch
        const response = await fetch(uri);
        const arrayBuffer = await response.arrayBuffer();
        return new Uint8Array(arrayBuffer);
      }
    } catch (error) {
      console.error('Error converting audio URI to data:', error);
      return null;
    }
  }

  // Start listening/recording
  async startListening(): Promise<void> {
    // MANDATORY: Check permission FIRST - early return, nothing else runs if denied
    const { status } = await Audio.requestPermissionsAsync();
    if (status !== 'granted') {
      this.emitError(
        AudioErrorType.MIC_PERMISSION_DENIED,
        'Microphone access is disabled. Enable it in Settings to continue.'
      );
      throw new Error('MIC_PERMISSION_DENIED');
    }

    console.log('🚀 START RECORDING BUTTON CLICKED');
    
    // block concurrent startListening calls
    if (this.isStarting) {
      console.log('⚠️ Already starting, ignoring duplicate call');
      return;
    }

    // Protection: If already recording, do nothing
    if (this.isListening || this.recording) {
      console.log('⚠️ Already listening or recording exists, skipping');
      return;
    }
    
    if (!this.isConnected) {
      this.emitError(
        AudioErrorType.NOT_CONNECTED,
        'Not connected to server. Restart the conversation to reconnect.',
        false
      );
      throw new Error('Not connected to server');
    }
  
    if (this.isListening) {
      console.log('Already listening');
      return;
    }
  
    this.isStarting = true; // block concurrent calls
  
    try {
      // Clean up any existing recording properly
      if (this.recording) {
        try {
          await this.recording.stopAndUnloadAsync();
        } catch (e) {
          console.log('No recording to clean up');
        }
        this.recording = null;
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      
      // Reset any previous recording state
      this.resetRecordingState();
      
      // Start recording
      await this.startMicrophoneRecording();
      this.isListening = true;
      this.onListeningChange?.(true);
      
      console.log('✅ Listening started successfully');
    } catch (error) {
      console.error('Error starting recording:', error);
      this.resetRecordingState();
      this.onListeningChange?.(false);
      const message =
          error instanceof Error ? error.message.toLowerCase() : '';
        if (
          message.includes('permission') ||
          message.includes('microphone') ||
          message.includes('not granted')
        ) {
          this.emitError(
            AudioErrorType.MIC_PERMISSION_DENIED,
            'Microphone access is disabled. Enable it in Settings to continue.'
          );
          throw new Error('MIC_PERMISSION_DENIED');
        } else {
          this.emitError(
            AudioErrorType.AUDIO_RECORDING_FAILED,
            'Recording failed. Please try again.',
            true
          );
        }
      throw error instanceof Error ? error : new Error(String(error));
    } finally {
      this.isStarting = false; // Release the lock
    }
  }

  // Start microphone recording
  private async startMicrophoneRecording(): Promise<void> {
    console.log('🎤 Starting microphone recording...');
    
    try {
      // Check permissions first
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') {
        throw new Error('Audio recording permission not granted');
      }
      console.log('✅ Audio permissions granted');
  
      // Clean up any existing recording properly
    if (this.recording) {
      try {
        await this.recording.stopAndUnloadAsync();
        console.log('✅ Previous recording stopped');
      } catch (error) {
        console.log('Recording was not active, continuing...');
      }
      console.log('✅ Previous recording stopped and unloaded successfully, changing recording state to null');
      this.recording = null;
    }
  
      // Use minimal recording options for maximum compatibility
      const recordingOptions: Audio.RecordingOptions = {
        android: {
          extension: '.wav',
          outputFormat: Audio.AndroidOutputFormat.DEFAULT,
          audioEncoder: Audio.AndroidAudioEncoder.DEFAULT,
          sampleRate: 16000,
          numberOfChannels: 1,
          bitRate: 128000,
        },
        ios: {
          extension: '.wav',
          outputFormat: Audio.IOSOutputFormat.LINEARPCM,
          audioQuality: Audio.IOSAudioQuality.HIGH,
          sampleRate: 16000,
          numberOfChannels: 1,
          bitRate: 128000,
          isMeteringEnabled: true, // Enable metering for audio levels
        },
        web: {
          mimeType: 'audio/wav',
        },
      };
  
      // Create new recording instance
      this.recording = new Audio.Recording();
      console.log('📱 Created new recording instance');
      
      // Prepare the recording with a delay to ensure proper initialization
      await new Promise(resolve => setTimeout(resolve, 100));
      await this.recording.prepareToRecordAsync(recordingOptions);
      console.log('✅ Recording prepared successfully');
      
      // Start real-time streaming
      this.startRealTimeStreaming();
  
      // Start recording
      await this.recording.startAsync();
      console.log('✅ Recording started successfully');
      
    } catch (error) {
      console.error('Error starting microphone recording:', error);
      if (this.recording) {
        try {
          await this.recording.stopAndUnloadAsync();
        } catch (_) {
          // ignore unload errors
        }
        this.recording = null;
      }
      this.stopRealTimeStreaming();
      throw error;
    }
  }
  // Start real-time streaming with proper timing
  private startRealTimeStreaming(): void {
    this.stopRealTimeStreaming(); // Clear any existing interval
    
    console.log('🎵 Starting real-time audio streaming...');
    this.lastSentDuration = 0;
    this.lastSentDataSize = 0;
    
    // Start audio level metering
    this.startAudioMetering();
    
    this.streamingInterval = setInterval(async () => {
      if (!this.recording || !this.isConnected || !this.isListening) {
        return;
      }
      
      try {
        // Get current recording status to check duration
        const status = await this.recording.getStatusAsync();
        if (status.isRecording && status.durationMillis) {
          const currentDuration = status.durationMillis;
          
          // Only send if we have new audio data (at least 200ms of new audio)
          if (currentDuration > this.lastSentDuration + 200) {
            await this.sendNewAudioChunk();
            this.lastSentDuration = currentDuration;
          }
        }
      } catch (error) {
        console.error('Error in streaming interval:', error);
      }
    }, this.STREAMING_INTERVAL);
  }

  // Start audio level metering for iOS - now calculates from actual audio data
  private startAudioMetering(): void {
    this.stopAudioMetering();
    
    // Audio levels are now calculated in sendNewAudioChunk from actual audio data
    // This interval is kept for fallback but won't be used if metering API doesn't work
    let meteringCheckCount = 0;
    
    this.meteringInterval = setInterval(async () => {
      if (!this.recording || !this.isListening) {
        return;
      }
      
      try {
        const status = await this.recording.getStatusAsync();
        if (status.isRecording && this.onAudioLevel) {
          meteringCheckCount++;
          
          // Try to use metering API if available
          if (status.meteringEnabled && status.meterLevel !== undefined && status.meterLevel > -160) {
            const dbLevel = status.meterLevel;
            
            // Convert dB to linear scale
            let normalizedLevel = (dbLevel + 160) / 160;
            normalizedLevel = Math.max(0, Math.min(1, normalizedLevel));
            normalizedLevel = normalizedLevel * 50;
            normalizedLevel = Math.pow(Math.min(normalizedLevel, 1), 0.5);
            const finalLevel = Math.max(0, Math.min(1, normalizedLevel));
            
            this.onAudioLevel(finalLevel);
          }
        }
      } catch (error) {
        // Silently handle errors
      }
    }, 200); // Check less frequently since we're using audio data calculation
  }

  // Stop audio level metering
  private stopAudioMetering(): void {
    if (this.meteringInterval) {
      clearInterval(this.meteringInterval);
      this.meteringInterval = null;
    }
  }

  // Stop real-time streaming
  private stopRealTimeStreaming(): void {
    if (this.streamingInterval) {
      clearInterval(this.streamingInterval);
      this.streamingInterval = null;
      console.log('🛑 Stopped real-time audio streaming');
    }
    this.stopAudioMetering();
  }

  // Send only new audio chunk (not the entire recording)
  private async sendNewAudioChunk(): Promise<void> {
    if (!this.recording || !this.isConnected) return;

    try {
      const uri = this.recording.getURI();
      if (uri) {
        const audioData = await this.convertUriToAudioData(uri);
        if (audioData && audioData.length > this.lastSentDataSize) {
          // Calculate how much new audio we have based on data size
          const newAudioSize = audioData.length - this.lastSentDataSize;
          
          if (newAudioSize > 100) { // Only send if we have meaningful new data
            // Send only the new portion of audio data
            const newAudioChunk = audioData.slice(this.lastSentDataSize);
            
            // Calculate audio level from the new chunk
            if (this.onAudioLevel && newAudioChunk.length > 0) {
              const audioLevel = this.calculateAudioLevel(newAudioChunk);
              this.onAudioLevel(audioLevel);
            }
            
            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
              this.ws.send(newAudioChunk);
              this.lastSentDataSize = audioData.length; // Update the last sent size
            }
          }
        }
      }
    } catch (error) {
      console.error('Error sending new audio chunk:', error);
    }
  }
  
  // Calculate RMS (Root Mean Square) audio level from PCM data (same as Android)
  private calculateAudioLevel(pcmData: Uint8Array): number {
    if (!pcmData || pcmData.length < 2) return 0;
    
    // Convert bytes to 16-bit signed integers (little-endian)
    const samples: number[] = [];
    let maxPeak = 0;
    
    // Skip WAV header if present (first 44 bytes typically)
    let dataStart = 0;
    if (pcmData.length > 44 && pcmData[0] === 0x52 && pcmData[1] === 0x49) {
      // Likely WAV header, skip it
      dataStart = 44;
    }
    
    for (let i = dataStart; i < pcmData.length - 1; i += 2) {
      // Little-endian 16-bit sample
      const sample = pcmData[i] | (pcmData[i + 1] << 8);
      // Convert unsigned to signed 16-bit
      const signedSample = sample > 32767 ? sample - 65536 : sample;
      samples.push(signedSample);
      maxPeak = Math.max(maxPeak, Math.abs(signedSample));
    }
    
    if (samples.length === 0) return 0;
    
    // Calculate RMS
    let sumSquares = 0;
    for (const sample of samples) {
      sumSquares += sample * sample;
    }
    const rms = Math.sqrt(sumSquares / samples.length);
    
    // Normalize RMS to 0-1 range (32768 is max 16-bit value)
    let normalized = rms / 32768;
    
    // Use peak as a multiplier for better sensitivity to loud sounds
    const peakNormalized = maxPeak / 32768;
    
    // Combine RMS with peak emphasis - peak gives extra boost
    normalized = normalized * 0.5 + peakNormalized * 0.5;
    
    // Apply aggressive scaling for speech
    normalized = normalized * 200; // Aggressive scaling
    
    // Apply less aggressive compression to preserve more variation
    // Use 0.6 instead of 0.4 to preserve more differences between levels
    normalized = Math.pow(Math.min(normalized, 1), 0.6);
    
    // Clamp to 0-1 range - NO artificial minimum
    const finalLevel = Math.max(0, Math.min(1, normalized));
    
    return finalLevel;
  }

  // Stop listening/recording
  async stopListening(): Promise<void> {
    try {
      // Stop keepalive
      this.stopKeepalive();
      
      // Stop real-time streaming first
      this.stopRealTimeStreaming();
      
      if (this.recording) {
        try {
          await this.recording.stopAndUnloadAsync();
        } catch (error) {
          // Recording was not active or already stopped
        }
        this.recording = null;
      }
      
      this.isListening = false;
      this.lastSentDuration = 0;
      this.lastSentDataSize = 0;
      this.onListeningChange?.(false);
      
    } catch (error) {
      console.error('❌ [iOS-STOP] Error stopping recording:', error);
    }
  }


  // Getters
  getConnectionStatus(): boolean {
    return this.isConnected;
  }

  getListeningStatus(): boolean {
    return this.isListening;
  }

  // Check if currently recording
  isRecording(): boolean {
    return this.recording !== null;
  }

  // Get platform information
  getPlatformInfo(): { platform: string; service: string; format: string } {
    return {
      platform: 'ios',
      service: 'expo-av (iOS Expo Go Compatible)',
      format: 'WAV'
    };
  }

  // Connect to WebSocket (public method for compatibility)
  async connectToWebSocket(): Promise<void> {
    return this.connectWebSocket();
  }

  // Cleanup resources
  async cleanup(): Promise<void> {
    try {
      console.log('🧹 [iOS-CLEANUP] Starting cleanup...');
      
      // Stop keepalive
      this.stopKeepalive();
      
      // Stop streaming first
      this.stopRealTimeStreaming();
      
      // Remove AppState listener
      if (this.appStateSubscription) {
        this.appStateSubscription.remove();
        this.appStateSubscription = null;
      }
      
      if (this.recording) {
        await this.recording.stopAndUnloadAsync();
        this.recording = null;
      }
      if (this.ws) {
        this.ws.close();
        this.ws = null;
      }
      this.isConnected = false;
      this.isListening = false;
      this.lastSentDuration = 0;
      this.lastSentDataSize = 0;
      
      console.log('✅ [iOS-CLEANUP] Cleanup complete');
    } catch (error) {
      console.error('❌ [iOS-CLEANUP] Error during cleanup:', error);
    }
  }
}

// Create and export singleton instance
export const audioRecordingService = new AudioRecordingService();

export default AudioRecordingService;
