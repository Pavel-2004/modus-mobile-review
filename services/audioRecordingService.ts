import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system/legacy';
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import AudioRecord from 'react-native-audio-record';
import { audioForegroundService } from './audioForegroundService';
import { AudioError, AudioErrorType } from './errors/audioErrors';

export interface WebSocketMessage {
  type: string;
  data?: any;
  [key: string]: unknown;
}

class AudioRecordingService {
  private recording: Audio.Recording | null = null;
  private audioRecord: any = null;
  private ws: WebSocket | null = null;
  private isConnected = false;
  private isListening = false;
  private streamingInterval: ReturnType<typeof setInterval> | null = null;
  private monitoringInterval: ReturnType<typeof setInterval> | null = null;
  private keepaliveInterval: ReturnType<typeof setInterval> | null = null;
  private lastSentDuration = 0;
  private lastSentDataSize = 0;
  private lastSentTimestamp = 0; // Track when we last sent audio to avoid duplicates
  private chunkCounter = 0; // Track chunk number for debugging
  private sessionActive = false;
  private startSentPending = false; // Guard: don't send a second "start" until session_opened (avoids "Session already active or starting")
  private usingWebMFormat = true; // Track if we're using WebM or fallback to AAC
  private appStateSubscription: any = null;
  private isStarting = false;
  
  private readonly WS_URL = 'wss://modus-backend.onrender.com/ws';
  private readonly STREAMING_INTERVAL = 2000; // Send audio every 500ms for better real-time performance

  // Event callbacks
  private onConnectionChange?: (connected: boolean) => void;
  private onListeningChange?: (listening: boolean) => void;
  private onTranscriptUpdate?: (transcript: string) => void;
  private onFinalTranscript?: (transcript: { speaker: number; text: string; confidence: number; timestamp: string }) => void;
  private onSessionOpened?: () => void;
  private onError?: (error: string) => void;
  private onAudioLevel?: (level: number) => void;

  constructor() {
    // Don't request permission here - it runs on app load and can fail before user taps Start.
    // Permission is requested when user taps Start (startListening() calls setupAudio() on Android).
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
      console.log(`📱 [APPSTATE] App state changed to: ${nextAppState}`);
      
      if (nextAppState === 'active') {
        console.log('📱 [APPSTATE] App foregrounded - checking connections...');
        this.stopKeepalive();
        // When app comes back to foreground, ensure everything is still connected
        if (this.isListening && this.ws?.readyState !== WebSocket.OPEN) {
          console.error('❌ [APPSTATE] WebSocket disconnected while in background! Reconnecting...');
          this.reconnectWebSocket();
        }
      } else if (nextAppState === 'background') {
        // Only start keepalive if we have an active WebSocket connection
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          console.log('📱 [APPSTATE] App backgrounded - starting keepalive pings...');
          this.startKeepalive();
        }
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
          // Silent ping - no need to log every ping
        } catch (error) {
          console.warn('⚠️ [KEEPALIVE] Failed to send ping:', error);
        }
      }
      // Don't spam logs if WebSocket is not open - this is expected during initialization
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

      // Restart session if we were listening (same as iOS); guard against double start
      if (this.isListening && !this.sessionActive && !this.startSentPending) {
        this.startSentPending = true;
        const startMessage = {
          type: 'start',
          timestamp: Date.now()
        };
        this.sendMessage(startMessage);
        console.log('✅ [RECONNECT] Sent start message to re-establish session');
      }

      console.log('✅ [RECONNECT] WebSocket reconnected successfully');
    } catch (error) {
      console.error('❌ [RECONNECT] Failed to reconnect WebSocket:', error);
    }
  }

  // Accept MP4 limitation and optimize for MP4 streaming
  private getUnifiedRecordingOptions(): Audio.RecordingOptions {
    return {
      android: {
        // Accept MP4 format - optimize for streaming
        extension: '.m4a', // MP4 format - accept limitation
        outputFormat: Audio.AndroidOutputFormat.MPEG_4,
        audioEncoder: Audio.AndroidAudioEncoder.AAC,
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
        bitRate: 256000,
      },
      web: {
        mimeType: 'audio/webm',
      },
    };
  }

  // Fallback recording options for Android - optimize for MP4 streaming
  private getAndroidFallbackRecordingOptions(fallbackLevel: number = 1): Audio.RecordingOptions {
    const fallbackOptions = [
      // Fallback 1: MP4 with different quality settings
      {
        android: {
          extension: '.m4a',
          outputFormat: Audio.AndroidOutputFormat.MPEG_4,
          audioEncoder: Audio.AndroidAudioEncoder.AAC,
          sampleRate: 16000,
          numberOfChannels: 1,
          bitRate: 64000, // Lower bitrate for faster streaming
        },
        ios: {
          extension: '.wav',
          outputFormat: Audio.IOSOutputFormat.LINEARPCM,
          audioQuality: Audio.IOSAudioQuality.HIGH,
          sampleRate: 16000,
          numberOfChannels: 1,
          bitRate: 256000,
        },
        web: {
          mimeType: 'audio/mp4',
        },
      },
      // Fallback 2: MP4 with default settings
      {
        android: {
          extension: '.m4a',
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
          bitRate: 256000,
        },
        web: {
          mimeType: 'audio/mp4',
        },
      },
      // Fallback 3: 3GPP (last resort, but will likely still be MP4)
      {
        android: {
          extension: '.3gp',
          outputFormat: Audio.AndroidOutputFormat.THREE_GPP,
          audioEncoder: Audio.AndroidAudioEncoder.AMR_NB,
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
          bitRate: 256000,
        },
        web: {
          mimeType: 'audio/3gpp',
        },
      }
    ];

    return fallbackOptions[Math.min(fallbackLevel - 1, fallbackOptions.length - 1)];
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
      // iOS: request permission and set audio mode (expo-av). Android: permission is requested
      // in the app when user taps Start (PermissionsAndroid) so we only set audio mode here.
      if (Platform.OS === 'ios') {
        const { status } = await Audio.requestPermissionsAsync();
        if (status !== 'granted') {
          console.warn('⚠️ Audio recording permission not granted, status:', status);
          throw new Error('Audio recording permission not granted. Please enable microphone access in your device settings.');
        }
      }

      // Configure audio mode with background support
      const audioModeConfig = {
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
        staysActiveInBackground: true, // Enable background audio
      };
      
      await Audio.setAudioModeAsync(audioModeConfig);
      
      console.log('✅ Audio configured for background recording');
      
    } catch (error) {
      console.error('❌ Failed to setup audio:', error);
      throw error;
    }
  }

  // Setup AudioRecord for continuous PCM streaming
  private async setupAudioRecord(): Promise<void> {
    try {
      console.log('🎙️ [SETUP] Setting up AudioRecord for continuous PCM streaming...');

      // On Android, setupAudio was already called at start of startListening(); just ensure config
      if (Platform.OS === 'android') {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      
      const options = {
        sampleRate: 16000,
        channels: 1,
        bitsPerSample: 16,
        audioSource: 6, // VOICE_RECOGNITION source
        // IMPORTANT: Set wavFile to null to get raw PCM chunks instead of WAV files
        wavFile: null as any // <-- Set to null to get raw PCM data
      };

      AudioRecord.init(options);
      // Bridge call is async: give native side time to create AudioRecord before start()
      await new Promise(resolve => setTimeout(resolve, 300));
      console.log('✅ [SETUP] AudioRecord.init() completed');
      
      // Set up the data callback for continuous streaming
      let dataCallbackCount = 0;
      AudioRecord.on('data', (data) => {
        dataCallbackCount++;
        if (dataCallbackCount % 50 === 0) {
          console.log(`📊 [AUDIO] Data callback fired ${dataCallbackCount} times - still recording!`);
        }
        // data is already a base64 string of raw PCM audio
        this.handleAudioData(data);
      });
      
      this.audioRecord = AudioRecord;
      console.log('✅ [SETUP] AudioRecord initialized for continuous PCM streaming');
    } catch (error) {
      console.error('❌ [SETUP] Failed to setup AudioRecord:', error);
      throw error;
    }
  }

  private lastAudioDataTime = 0;
  private audioDataCounter = 0;

  // Calculate RMS (Root Mean Square) audio level from PCM data
  private calculateAudioLevel(pcmData: Uint8Array): number {
    if (!pcmData || pcmData.length < 2) return 0;
    
    // Convert bytes to 16-bit signed integers (little-endian)
    const samples: number[] = [];
    let maxPeak = 0;
    
    for (let i = 0; i < pcmData.length - 1; i += 2) {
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
    // Speech RMS is typically 0.001-0.01 (very quiet), so we need scaling
    normalized = normalized * 200; // Aggressive scaling
    
    // Apply less aggressive compression to preserve more variation
    // Use 0.6 instead of 0.4 to preserve more differences between levels
    normalized = Math.pow(Math.min(normalized, 1), 0.6);
    
    // Clamp to 0-1 range - NO artificial minimum
    const finalLevel = Math.max(0, Math.min(1, normalized));
    
    return finalLevel;
  }

  // Handle incoming audio data from continuous streaming
  private handleAudioData(base64Data: string): void {
    if (!this.isConnected || !this.isListening) {
      return;
    }

    try {
      this.audioDataCounter++;
      this.lastAudioDataTime = Date.now();
      
      // Convert base64 to ArrayBuffer
      const binaryString = atob(base64Data);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      
      // Calculate and emit audio level on EVERY chunk for responsive visualization
      if (this.onAudioLevel && bytes.length > 0) {
        const audioLevel = this.calculateAudioLevel(bytes);
        // Emit the actual calculated level - no artificial minimum
        this.onAudioLevel(audioLevel);
      }
      
      // Send raw PCM data directly to WebSocket
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength
        ));
      } else {
        console.error('❌ [AUDIO] WebSocket not ready! State:', this.ws?.readyState);
      }
    } catch (error) {
      console.error('❌ [AUDIO] Error handling audio data:', error);
    }
  }

  // Validate audio data format and integrity
  private validateAudioData(audioData: Uint8Array): boolean {
    if (!audioData || audioData.length < 100) {
      console.error('Audio data too small or null');
      return false;
    }

    // Check for basic audio file structure
    if (audioData.length >= 4) {
      const header = String.fromCharCode(audioData[0], audioData[1], audioData[2], audioData[3]);
      if (header !== 'RIFF' && Platform.OS === 'ios') {
        console.warn('Audio data may not be in WAV format, header:', header);
        // Don't fail here as some audio formats might work
      } else if (Platform.OS === 'android') {
        // Android: Accept WebM format (EBML header) or other formats
        if (header === 'RIFF') {
        } else if (audioData[0] === 0x1A && audioData[1] === 0x45 && 
                   audioData[2] === 0xDF && audioData[3] === 0xA3) {
        } else {
        }
      }
    }

    return true;
  }

  // Enhanced audio format validation with detailed format detection
  private validateAudioFormat(audioData: Uint8Array): { isValid: boolean; format: string; details?: string } {
    if (!audioData || audioData.length < 12) {
      return { isValid: false, format: 'too_small' };
    }

    // Check for WAV (RIFF header)
    if (audioData[0] === 0x52 && audioData[1] === 0x49 && 
        audioData[2] === 0x46 && audioData[3] === 0x46) {
      return { isValid: true, format: 'wav' };
    }

    // Check for WebM (EBML header)
    if (audioData[0] === 0x1A && audioData[1] === 0x45 && 
        audioData[2] === 0xDF && audioData[3] === 0xA3) {
      return { isValid: true, format: 'webm' };
    }

    // Check for MP4/M4A (ftyp box) - Enhanced validation
    if (audioData.length >= 8) {
      const ftypCheck = audioData.slice(4, 8);
      if (String.fromCharCode(...ftypCheck) === 'ftyp') {
        // Additional MP4 validation
        const mp4Validation = this.validateMP4Structure(audioData);
        return { 
          isValid: mp4Validation.isValid, 
          format: 'mp4', 
          details: mp4Validation.details 
        };
      }
    }

    // Check for AAC/ADTS
    if (audioData[0] === 0xFF && (audioData[1] & 0xF0) === 0xF0) {
      return { isValid: true, format: 'aac' };
    }

    // Check for AAC ADIF (Alternative Data Interchange Format)
    if (audioData[0] === 0x41 && audioData[1] === 0x44 && 
        audioData[2] === 0x49 && audioData[3] === 0x46) {
      return { isValid: true, format: 'aac_adif' };
    }

    // Check for 3GPP format (AMR)
    if (audioData[0] === 0x23 && audioData[1] === 0x21 && 
        audioData[2] === 0x41 && audioData[3] === 0x4D) {
      return { isValid: true, format: '3gpp' };
    }

    return { isValid: false, format: 'unknown' };
  }

  // Validate MP4 structure and content
  private validateMP4Structure(audioData: Uint8Array): { isValid: boolean; details: string } {
    try {
      // Check for valid MP4 box structure
      if (audioData.length < 8) {
        return { isValid: false, details: 'Too small for MP4 box' };
      }

      // Read first box size (big-endian)
      const boxSize = (audioData[0] << 24) | (audioData[1] << 16) | (audioData[2] << 8) | audioData[3];
      
      // Check for reasonable box size
      if (boxSize < 8 || boxSize > audioData.length) {
        return { isValid: false, details: `Invalid box size: ${boxSize}` };
      }

      // Check for ftyp box type
      const boxType = String.fromCharCode(audioData[4], audioData[5], audioData[6], audioData[7]);
      if (boxType !== 'ftyp') {
        return { isValid: false, details: `Expected ftyp, got: ${boxType}` };
      }

      // Check for valid brand (should be at offset 8-11)
      if (audioData.length >= 12) {
        const brand = String.fromCharCode(audioData[8], audioData[9], audioData[10], audioData[11]);
        const validBrands = ['isom', 'mp41', 'mp42', '3gp4', '3gp5', '3gp6', 'avc1', 'M4A '];
        
        if (validBrands.includes(brand)) {
          return { isValid: true, details: `Valid MP4 with brand: ${brand}` };
        } else {
          return { isValid: false, details: `Unknown MP4 brand: ${brand}` };
        }
      }

      return { isValid: true, details: 'Valid MP4 structure' };
    } catch (error) {
      return { isValid: false, details: `MP4 validation error: ${error}` };
    }
  }

  // Reset recording state
  private resetRecordingState(): void {
    this.recording = null;
    this.isListening = false;
    this.lastSentDuration = 0;
    this.lastSentDataSize = 0;
    this.lastSentTimestamp = 0;
    this.chunkCounter = 0;
    this.stopRealTimeStreaming();
  }

  // Initialize app connection - call this when app starts
  async initializeAppConnection(): Promise<void> {
    
    try {
      // First connect to WebSocket
      await this.connectWebSocket();
      
      // Wait for connection to be established
      await this.waitForConnection();
      
      // Send start only once per connection; second start causes "Session already active or starting"
      if (!this.sessionActive && !this.startSentPending) {
        this.startSentPending = true;
        const startMessage = {
          type: 'start',
          timestamp: Date.now()
        };
        this.sendMessage(startMessage);
      }
      
    } catch (error) {
      console.error('Failed to initialize app connection:', error);
      // Don't call onError or throw - let the app continue without server connection (same as iOS)
    }
  }

  async connectToWebSocket(): Promise<void> {
    
    try {
      // Connect to WebSocket if not already connected
      if (!this.isConnected) {
        await this.connectWebSocket();
        await this.waitForConnection();
      }
      
      // Only send start if we don't already have a session and haven't sent start yet (avoids double start)
      if (!this.sessionActive && !this.startSentPending) {
        this.startSentPending = true;
        const startMessage = {
          type: 'start',
          timestamp: Date.now()
        };
        this.sendMessage(startMessage);
      }
      
      
    } catch (error) {
      console.error('Failed to connect to WebSocket:', error);
      this.emitError(
        AudioErrorType.WS_CONNECTION_FAILED,
        'Failed to connect to server. Please check your internet connection.',
        false
      );
      throw error;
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

  private async connectWebSocket(): Promise<void> {
    return new Promise(async (resolve, reject) => {
      if (this.ws) {
        this.ws.close();
      }

      try {
        this.ws = new WebSocket(this.WS_URL);
        
        // CRITICAL: Set binary type immediately after creation for raw PCM data
        this.ws.binaryType = 'arraybuffer';
        
        this.ws.onopen = () => {
          this.isConnected = true;
          this.onConnectionChange?.(true);
          
          resolve();
        };
        
        this.ws.onerror = (error) => {
          console.error('❌ WebSocket error:', error);
          this.isConnected = false;
          this.sessionActive = false;
          this.onConnectionChange?.(false);
          reject(error);
        };
        
        this.ws.onclose = (event) => {
          this.isConnected = false;
          this.sessionActive = false;
          this.startSentPending = false;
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
        console.error('Failed to connect to WebSocket:', error);
        reject(error);
      }
    });
  }

  private handleWebSocketMessage(event: MessageEvent): void {
    // On Android, event.data can sometimes be a Blob instead of string (RN/WebSocket quirk)
    if (event.data instanceof ArrayBuffer) {
      return;
    }
    if (typeof event.data === 'object' && event.data !== null && 'text' in event.data && typeof (event.data as Blob).text === 'function') {
      (event.data as Blob).text().then((text: string) => this.handleWebSocketMessagePayload(text)).catch((err: unknown) => {
        console.error('❌ [WS] Android: failed to read Blob as text', err);
      });
      return;
    }
    const raw = typeof event.data === 'string' ? event.data : null;
    if (raw === null) {
      if (Platform.OS === 'android') {
        console.warn('📥 [WS] Android: event.data is not string or Blob', typeof event.data);
      }
      return;
    }
    this.handleWebSocketMessagePayload(raw);
  }

  private handleWebSocketMessagePayload(raw: string): void {
    try {
      const message = JSON.parse(raw);
      // AFK is frontend-driven on mobile; ignore any legacy server AFK events.
      if (
        typeof message.type === 'string' &&
        (message.type.startsWith('afk_') || message.type === 'transcript_marker')
      ) {
        return;
      }
      console.log(`📨 [WS] Received message type: ${message.type}, AppState: ${AppState.currentState}`);

      switch (message.type) {
        case 'connection_established':
          console.log('✅ [WS] Connection established');
          break;
        case 'session_opened':
          this.sessionActive = true;
          this.startSentPending = false;
          console.log('✅ [WS] Session opened');
          this.onSessionOpened?.();
          break;
        case 'transcript':
        case 'partial_transcript':
          if (message.text) {
            console.log(`📝 [WS] Transcript received: "${message.text}"`);
            this.onTranscriptUpdate?.(message.text);
          }
          break;
        case 'final_transcript':
          if (message.text && message.speaker !== undefined && message.timestamp) {
            console.log(`✅ [WS] Final transcript: "${message.text}" (speaker: ${message.speaker})`);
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
          console.log('✅ [WS] Session established with server');
          break;
        case 'session_closed':
        case 'stopped':
          console.log('🔌 [WS] Session closed by server');
          break;
        case 'pong':
          console.log('💓 [WS] Pong received - connection alive');
          break;
        case 'error':
          this.startSentPending = false;
          // Suppress "Invalid message format" errors as they're not critical
          if (message.error && message.error.includes('Invalid message format')) {
            console.log('⚠️ [WS] Suppressed Invalid message format error');
            break;
          }
          console.error('❌ [WS] Server error:', message.error);
          this.emitError(
            AudioErrorType.WS_DISCONNECTED,
            typeof message.error === 'string' ? message.error : 'Server error. Restart the conversation to try again.',
            false
          );
          break;
        default:
          console.log('📥 [WS] Unknown message type:', message.type);
      }
    } catch (error) {
      console.error('❌ [WS] Error parsing WebSocket message:', error);
      if (Platform.OS === 'android') {
        console.warn('📥 [WS] Android: raw length=', raw?.length, 'first 80 chars=', typeof raw === 'string' ? raw.slice(0, 80) : '');
      }
    }
  }

  private sendMessage(message: WebSocketMessage): void {
    console.log(message, 'message')
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    } else {
      console.error('WebSocket not connected, cannot send message');
    }
  }

  /** Send JSON on the live session WebSocket (same pipe as audio / transcripts / AFK). */
  sendSessionJson(payload: Record<string, unknown>): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) {
      console.warn('[WS] sendSessionJson: socket not open', payload?.type);
      return false;
    }
    try {
      this.ws.send(JSON.stringify(payload));
      return true;
    } catch (e) {
      console.error('[WS] sendSessionJson failed', e);
      return false;
    }
  }

  // Convert audio URI to Uint8Array for WebSocket transmission
  // FIXED: Use direct ArrayBuffer reading to prevent Android audio corruption
  private async convertUriToAudioData(uri: string): Promise<Uint8Array | null> {
    try {
      if (uri.startsWith('file://')) {
        console.log('📁 Loading local audio file:', uri);
        
        const fileInfo = await FileSystem.getInfoAsync(uri);
        if (!fileInfo.exists) {
          console.error('Audio file does not exist:', uri);
          return null;
        }
        
        // Validate file size (should be reasonable for audio)
        if (fileInfo.size && fileInfo.size < 100) {
          console.error('Audio file too small, likely corrupted:', fileInfo.size, 'bytes');
          return null;
        }
        
        // FIXED: Read directly as ArrayBuffer instead of base64 to prevent corruption
        const response = await fetch(uri);
        if (!response.ok) {
          console.error('Failed to fetch local audio file:', response.status);
          return null;
        }
        
        const arrayBuffer = await response.arrayBuffer();
        const bytes = new Uint8Array(arrayBuffer);
        
        // DIAGNOSTIC: Check what Android is actually recording
        
        // Try to determine actual file type
        const firstBytes = bytes.slice(0, 32);
        
        // Check for common audio file signatures
        const header = String.fromCharCode(...firstBytes.slice(0, 4));
        
        if (header === 'RIFF') {
        } else if (firstBytes[0] === 0x1A && firstBytes[1] === 0x45 && 
                   firstBytes[2] === 0xDF && firstBytes[3] === 0xA3) {
        } else if (firstBytes[4] === 0x66 && firstBytes[5] === 0x74 && firstBytes[6] === 0x79 && firstBytes[7] === 0x70) {
          // Enhanced MP4 validation
          const mp4Validation = this.validateMP4Structure(firstBytes);
          if (mp4Validation.isValid) {
          } else {
          }
        } else if (firstBytes[0] === 0xFF && (firstBytes[1] & 0xF0) === 0xF0) {
        } else if (firstBytes[0] === 0x41 && firstBytes[1] === 0x44 && 
                   firstBytes[2] === 0x49 && firstBytes[3] === 0x46) {
        } else if (firstBytes[0] === 0x23 && firstBytes[1] === 0x21 && 
                   firstBytes[2] === 0x41 && firstBytes[3] === 0x4D) {
        } else {
        }
        
        // Validate audio data integrity
        if (!this.validateAudioData(bytes)) {
          console.error('Audio data validation failed');
          return null;
        }
        
        console.log('First 16 bytes:', Array.from(bytes.slice(0, 16)).map(b => '0x' + b.toString(16).padStart(2, '0')).join(' '));
        
        return bytes;
      } else {
        // For remote URIs, use fetch
        console.log('🌐 Loading remote audio file:', uri);
        const response = await fetch(uri);
        if (!response.ok) {
          console.error('Failed to fetch remote audio file:', response.status);
          return null;
        }
        const arrayBuffer = await response.arrayBuffer();
        return new Uint8Array(arrayBuffer);
      }
    } catch (error) {
      console.error('Error converting audio URI to data:', error);
      return null;
    }
  }


  // Start monitoring to detect if recording stops
  private startMonitoring(): void {
    console.log('🔍 [MONITOR] Starting audio monitoring...');
    this.stopMonitoring(); // Clear any existing monitor
    
    this.lastAudioDataTime = Date.now();
    this.audioDataCounter = 0;
    
    this.monitoringInterval = setInterval(async () => {
      const timeSinceLastAudio = Date.now() - this.lastAudioDataTime;
      const currentChunkCount = this.audioDataCounter;
      
      console.log(`🔍 [MONITOR] Audio check - Time since last audio: ${timeSinceLastAudio}ms, Total chunks: ${currentChunkCount}, isListening: ${this.isListening}`);
      
      // Check if no new audio data in the last 3 seconds
      if (timeSinceLastAudio > 3000 && this.isListening) {
        console.error('🚨 [MONITOR] WARNING: No audio data received for 3+ seconds! Recording has stopped!');
        console.error(`🚨 [MONITOR] Current state - isListening: ${this.isListening}, isConnected: ${this.isConnected}, audioRecord: ${!!this.audioRecord}`);
        console.error('🔄 [MONITOR] Attempting to restart AudioRecord...');
        
        try {
          // Stop current AudioRecord
          if (this.audioRecord) {
            this.audioRecord.stop();
            this.audioRecord = null;
          }
          
          // Restart AudioRecord
          await this.setupAudioRecord();
          this.audioRecord.start();
          
          // Reset monitoring
          this.lastAudioDataTime = Date.now();
          this.audioDataCounter = 0;
          
          console.log('✅ [MONITOR] AudioRecord restarted successfully!');
        } catch (error) {
          console.error('❌ [MONITOR] Failed to restart AudioRecord:', error);
          this.emitError(
            AudioErrorType.AUDIO_STREAM_INTERRUPTED,
            'Recording stopped unexpectedly. Restart the conversation to continue.',
            false
          );
        }
      }
    }, 3000); // Check every 3 seconds
  }

  private stopMonitoring(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
      console.log('🔍 [MONITOR] Stopped audio monitoring');
    }
  }

  /** Check/request microphone permission. Returns true only if granted. Called FIRST before any other startListening logic. */
  private async checkMicrophonePermission(): Promise<boolean> {
    if (Platform.OS === 'android') {
      try {
        const granted = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
        if (granted) return true;
        const result = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          {
            title: 'Microphone Permission',
            message: 'This app needs microphone access to record and transcribe your meetings.',
            buttonPositive: 'Allow',
          }
        );
        return result === PermissionsAndroid.RESULTS.GRANTED;
      } catch {
        return false;
      }
    }
    const { status } = await Audio.requestPermissionsAsync();
    return status === 'granted';
  }
  
  // Start listening/recording
  async startListening(): Promise<void> {
    // MANDATORY: Check permission FIRST - early return, nothing else runs if denied
    const hasPermission = await this.checkMicrophonePermission();
    if (!hasPermission) {
      this.emitError(
        AudioErrorType.MIC_PERMISSION_DENIED,
        'Microphone access is disabled. Enable it in Settings to continue.'
      );
      throw new Error('MIC_PERMISSION_DENIED');
    }

    console.log('🚀 [START] ==================== START RECORDING BUTTON CLICKED ====================');
    console.log(`🚀 [START] Current state - isConnected: ${this.isConnected}, isListening: ${this.isListening}`);

    if (this.isStarting) {
      console.log('⚠️ [START] Already starting, ignoring duplicate call');
      return;
    }

    if (this.isListening || this.audioRecord) {
      console.log('⚠️ [START] Already listening or recording exists, skipping');
      return;
    }

    if (!this.isConnected) {
      console.log('🔄 [START] Not connected - attempting to connect...');
      try {
        await this.connectWebSocket();
        await this.waitForConnection();
        if (!this.sessionActive && !this.startSentPending) {
          this.startSentPending = true;
          this.sendMessage({ type: 'start', timestamp: Date.now() });
          console.log('✅ [START] Sent start message after reconnect');
        }
        console.log('✅ [START] Connected, proceeding to start recording');
      } catch (err) {
        console.error('❌ [START] Cannot start - not connected to server', err);
        this.emitError(
          AudioErrorType.NOT_CONNECTED,
          'Not connected to server. Restart the conversation to reconnect.',
          false
        );
        throw err instanceof Error ? err : new Error(String(err));
      }
    }

    this.isStarting = true;
    try {
      // On Android, request permission first so the dialog shows in foreground before any other work
      if (Platform.OS === 'android') {
        await this.setupAudio();
      }
      console.log('📱 [START] Starting foreground service...');
      // Start foreground service for background recording (Android only)
      await audioForegroundService.start();
      console.log('✅ [START] Foreground service started');
      
      // Reset any previous recording state
      console.log('🔄 [START] Resetting recording state...');
      this.resetRecordingState();
      
      // Start recording
      console.log('🎙️ [START] Starting microphone recording...');
      await this.startMicrophoneRecording();
      
      this.isListening = true;
      this.onListeningChange?.(true);
      
      // Start monitoring
      this.startMonitoring();
      
      console.log('✅ [START] ==================== RECORDING STARTED SUCCESSFULLY ====================');
    } catch (error) {
      console.error('❌ [START] Error starting recording:', error);
      this.resetRecordingState();
      // Make sure to stop the foreground service if recording failed
      await audioForegroundService.stop();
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
          throw error instanceof Error ? error : new Error(String(error));
        }

        this.emitError(
          AudioErrorType.AUDIO_RECORDING_FAILED,
          'Recording failed. Please try again.'
        );
        throw error instanceof Error ? error : new Error(String(error));
    } finally {
      this.isStarting = false;
    }
  }

  // Start microphone recording
  private async startMicrophoneRecording(): Promise<void> {
    const tryStart = async (isRetry: boolean): Promise<void> => {
      if (isRetry) {
        console.log('🔄 [MIC] Retrying AudioRecord init after previous failure...');
        await new Promise(resolve => setTimeout(resolve, 400));
      }
      await this.setupAudioRecord();
      console.log('✅ [MIC] AudioRecord setup complete, starting recording...');
      await new Promise(resolve => setTimeout(resolve, 100));
      this.audioRecord.start();
    };

    try {
      console.log('🎙️ [MIC] Starting microphone recording with AudioRecord...');
      await tryStart(false);
      console.log('✅ [MIC] AudioRecord.start() called successfully');
      console.log('✅ [MIC] AudioRecord recording started with continuous PCM streaming');
      console.log('✅ [MIC] Continuous PCM streaming active via data callback');
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const isNotInitialized =
        msg.includes('not initialized') ||
        msg.includes('not ready') ||
        msg.includes('STATE_');
      if (isNotInitialized) {
        console.warn('⚠️ [MIC] AudioRecord not ready, retrying once...');
        try {
          await tryStart(true);
          console.log('✅ [MIC] Recording started after retry');
          return;
        } catch (retryError) {
          console.error('❌ [MIC] Retry failed:', retryError);
          throw retryError;
        }
      }
      throw error;
    }
  }

  // Start real-time streaming with AudioRecord
  private startRealTimeStreaming(): void {
    this.stopRealTimeStreaming(); // Clear any existing interval
    
    console.log('🔄 Starting continuous PCM audio streaming...');
    
    this.lastSentDuration = 0;
    this.lastSentDataSize = 0;
    
    // For Android: Continuous streaming is handled by the 'data' callback
    // No interval needed - data comes automatically via AudioRecord.on('data')
    console.log('✅ Continuous PCM streaming active via AudioRecord data callback');
  }

  // Stop real-time streaming
  private stopRealTimeStreaming(): void {
    if (this.streamingInterval) {
      clearInterval(this.streamingInterval);
      this.streamingInterval = null;
      console.log('🛑 Stopped real-time audio streaming');
    }
  }


  // REMOVED: MP4 chunking methods - now using unified WAV chunked streaming
  private async createAndSendNewMP4Chunk_DEPRECATED(): Promise<void> {
    if (!this.recording || !this.isConnected) return;

    try {
      // Check if we have enough new audio data (at least 200ms since last send)
      const currentTime = Date.now();
      if (currentTime - this.lastSentTimestamp < 200) {
        console.log('Not enough time elapsed since last send, skipping chunk');
        return;
      }

      // Stop current recording to get a complete MP4 file
      await this.recording.stopAndUnloadAsync();
      const currentUri = this.recording.getURI();
      
      if (!currentUri) {
        console.log('No recording URI available yet');
        // Restart recording
        await this.startNewRecording_DEPRECATED();
        return;
      }

      // Get the complete audio data
      const audioData = await this.convertUriToAudioData(currentUri);
      if (!audioData) {
        console.log('Failed to convert audio data, skipping chunk');
        // Restart recording
        await this.startNewRecording_DEPRECATED();
        return;
      }

      // Check if we have meaningful audio data (at least 1KB)
      if (audioData.length < 1000) {
        console.log('Audio data too small, skipping chunk:', audioData.length, 'bytes');
        // Restart recording
        await this.startNewRecording_DEPRECATED();
        return;
      }

      // Validate audio format before sending
      const validation = this.validateAudioFormat(audioData);
      if (!validation.isValid) {
        // Restart recording
        await this.startNewRecording_DEPRECATED();
        return;
      }

      // Send the complete MP4 file as a chunk
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        // Send as ArrayBuffer
        this.ws.send(audioData.buffer.slice(
          audioData.byteOffset, 
          audioData.byteOffset + audioData.byteLength
        ));
        
        // Update tracking to prevent duplicate sends
        this.lastSentTimestamp = currentTime;
        this.chunkCounter++;
        
        // Log buffer with timestamp
        const timestamp = new Date().toISOString();
        console.log(`[${timestamp}] Buffer:`, Array.from(audioData.slice(0, 16)).map(b => '0x' + b.toString(16).padStart(2, '0')).join(' '));
      } else {
      }

      // Clean up the old file
      try {
        await FileSystem.deleteAsync(currentUri, { idempotent: true });
      } catch (error) {
        console.log('Could not delete old audio file:', error);
      }

      // Start a new recording for the next chunk
      await this.startNewRecording_DEPRECATED();

    } catch (error) {
      console.error('Error creating and sending MP4 chunk:', error);
      // Try to restart recording
      try {
        await this.startNewRecording_DEPRECATED();
      } catch (restartError) {
        console.error('Failed to restart recording:', restartError);
      }
    }
  }

  // REMOVED: Start new recording method - now using unified WAV chunked streaming
  private async startNewRecording_DEPRECATED(): Promise<void> {
    try {
      // Create new recording instance
      this.recording = new Audio.Recording();
      
      // Get recording options
      const recordingOptions = this.getUnifiedRecordingOptions();
      
      // Prepare the recording
      await this.recording.prepareToRecordAsync(recordingOptions);
      
      // Start recording
      await this.recording.startAsync();
      
      console.log('🔄 Started new recording for next chunk');
    } catch (error) {
      console.error('Error starting new recording:', error);
      throw error;
    }
  }

  // REMOVED: sendNewAudioChunk method - now using continuous PCM streaming via data callback

  // Stop listening/recording
  async stopListening(): Promise<void> {
    console.log('🛑 [STOP] ==================== STOP RECORDING ====================');
    
    try {
      // Stop monitoring
      this.stopMonitoring();
      
      // Stop keepalive
      this.stopKeepalive();
      
      // Stop real-time streaming first
      this.stopRealTimeStreaming();
      
      // Stop AudioRecord recording
      if (this.audioRecord) {
        try {
          console.log('🛑 [STOP] Stopping AudioRecord...');
          this.audioRecord.stop();
          console.log('✅ [STOP] AudioRecord recording stopped successfully');
        } catch (error) {
          console.log('⚠️ [STOP] AudioRecord was not active or already stopped');
        }
        this.audioRecord = null;
      }
      
      // Stop foreground service
      console.log('🛑 [STOP] Stopping foreground service...');
      await audioForegroundService.stop();
      console.log('✅ [STOP] Foreground service stopped');
      
      this.isListening = false;
      this.lastSentDuration = 0;
      this.lastSentDataSize = 0;
      this.onListeningChange?.(false);
      
      console.log(`✅ [STOP] Recording stopped - Total audio chunks processed: ${this.audioDataCounter}`);
      console.log('✅ [STOP] ==================== RECORDING STOPPED ====================');
    } catch (error) {
      console.error('❌ [STOP] Error stopping recording:', error);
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

  // Cleanup resources
  async cleanup(): Promise<void> {
    try {
      console.log('🧹 [CLEANUP] Starting cleanup...');
      
      // Stop monitoring
      this.stopMonitoring();
      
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
      
      // Stop foreground service if running
      await audioForegroundService.stop();
      
      this.isConnected = false;
      this.isListening = false;
      this.lastSentDuration = 0;
      this.lastSentDataSize = 0;
      
      console.log('✅ [CLEANUP] Cleanup complete');
    } catch (error) {
      console.error('❌ [CLEANUP] Error during cleanup:', error);
    }
  }

  /*
   * ANDROID CONTINUOUS PCM STREAMING SOLUTION:
   * 
   * PROBLEM: Android AudioRecord with WAV files caused gaps and quality issues due to stop/start cycles
   * 
   * SOLUTION IMPLEMENTED:
   * - iOS: Chunked streaming with WAV format (works perfectly)
   * - Android: Continuous PCM streaming via AudioRecord data callback
   * 
   * HOW IT WORKS:
   * 1. iOS: Uses WAV chunked streaming for real-time performance
   * 2. Android: Uses AudioRecord without wavFile option to get raw PCM chunks
   * 3. Android: Uses 'data' event callback for continuous streaming
   * 4. No gaps, no duplicate data, no WAV headers in stream
   * 
   * KEY INSIGHT:
   * - AudioRecord without wavFile gives raw PCM data chunks
   * - Continuous streaming eliminates gaps between chunks
   * - Raw PCM format matches what Deepgram expects (linear16)
   * - Same quality as iOS but with different implementation
   * 
   * ANDROID CONFIGURATION:
   * - sampleRate: 16000
   * - channels: 1
   * - bitsPerSample: 16
   * - audioSource: 6 (VOICE_RECOGNITION)
   * - NO wavFile option (gets raw PCM)
   * 
   * SERVER-SIDE HANDLING:
   * - iOS chunks: Process WAV chunks immediately
   * - Android chunks: Process raw PCM chunks (linear16 format)
   * - Both formats work with Deepgram's linear16 encoding
   * 
   * SERVER-SIDE VERIFICATION CODE:
   * ws.on('message', async (message) => {
   *   if (Buffer.isBuffer(message) && message.length > 100) {
   *     console.log('📥 Server received first 8 bytes:', 
   *       Array.from(message.slice(0, 8))
   *         .map(b => '0x' + b.toString(16).padStart(2, '0'))
   *         .join(' '));
   *   }
   * });
   */

  /**
   * Get the platform information
   */
  getPlatformInfo() {
    return {
      platform: Platform.OS,
      service: Platform.OS === 'android' ? 'AudioRecord PCM' : 'Expo AV WAV',
      format: Platform.OS === 'android' ? 'Raw PCM' : 'WAV Audio',
      streaming: Platform.OS === 'android' ? 'Continuous PCM streaming' : 'Real-time WAV streaming',
      note: Platform.OS === 'android' ? 'Continuous PCM streaming via data callback' : 'WAV audio recording'
    };
  }
}

// Create and export singleton instance
export const audioRecordingService = new AudioRecordingService();

export default AudioRecordingService;
