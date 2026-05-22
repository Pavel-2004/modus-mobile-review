import { Audio } from 'expo-av';

export interface AudioProcessorConfig {
  sampleRate?: number;
  channels?: number;
  bitDepth?: number;
  chunkSize?: number;
}

export class AudioProcessor {
  private config: Required<AudioProcessorConfig>;
  private recording: Audio.Recording | null = null;
  private isProcessing = false;
  private audioQueue: string[] = [];
  private processInterval: NodeJS.Timeout | null = null;

  public onAudioData?: (audioData: string) => void;
  public onError?: (error: Error) => void;

  constructor(config: AudioProcessorConfig = {}) {
    this.config = {
      sampleRate: config.sampleRate || 16000,
      channels: config.channels || 1,
      bitDepth: config.bitDepth || 16,
      chunkSize: config.chunkSize || 1024
    };
  }

  public async startProcessing(recording: Audio.Recording): Promise<void> {
    console.log('🎤 AUDIO PROCESSOR START PROCESSING CALLED');
    
    if (this.isProcessing) {
      throw new Error('Audio processing already started');
    }

    this.recording = recording;
    this.isProcessing = true;
    console.log('✅ AUDIO PROCESSOR INITIALIZED AND READY');

    // Set up audio mode for optimal recording
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
      shouldDuckAndroid: true,
      playThroughEarpieceAndroid: false,
      staysActiveInBackground: true,
    });

    // Start processing audio chunks
    this.startChunkProcessing();
  }

  public stopProcessing(): void {
    this.isProcessing = false;
    this.recording = null;
    
    if (this.processInterval) {
      clearInterval(this.processInterval);
      this.processInterval = null;
    }

    // Clear any remaining audio in queue
    this.audioQueue = [];
  }

  private startChunkProcessing(): void {
    // For real-time processing, we need to capture audio chunks periodically
    // This is a simplified approach - in production you might want to use
    // native modules for more efficient real-time audio streaming
    
    this.processInterval = setInterval(async () => {
      if (!this.isProcessing || !this.recording) {
        return;
      }

      try {
        // Get current recording status
        const status = await this.recording.getStatusAsync();
        
        if (status.isRecording && status.durationMillis) {
          // This is a simplified approach - you might need to implement
          // actual real-time audio chunk extraction using native modules
          // For now, we'll simulate audio chunks
          const simulatedAudioChunk = this.generateSimulatedAudioChunk();
          console.log('🎵 AudioProcessor generating chunk:', {
            chunkLength: simulatedAudioChunk.length,
            durationMs: status.durationMillis,
            hasCallback: !!this.onAudioData
          });
          this.onAudioData?.(simulatedAudioChunk);
        }
      } catch (error) {
        console.error('Error processing audio chunk:', error);
        this.onError?.(error as Error);
      }
    }, 100); // Process every 100ms
  }

  private generateSimulatedAudioChunk(): string {
    // This is a placeholder - in a real implementation, you would extract
    // actual audio data from the recording stream
    // For AssemblyAI, you need PCM audio data as base64
    
    const bufferSize = this.config.chunkSize;
    const buffer = new ArrayBuffer(bufferSize * 2); // 16-bit audio
    const view = new Int16Array(buffer);
    
    // Generate silence or noise for simulation
    for (let i = 0; i < bufferSize; i++) {
      view[i] = 0; // Silence
    }
    
    // Convert to base64
    const uint8Array = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < uint8Array.byteLength; i++) {
      binary += String.fromCharCode(uint8Array[i]);
    }
    
    return btoa(binary);
  }

  public async extractAudioFromRecording(uri: string): Promise<string> {
    try {
      // For completed recordings, we can extract the audio data
      // This would typically involve reading the file and converting to the required format
      
      // Placeholder implementation - you would need to implement actual audio file reading
      // and conversion to PCM format for AssemblyAI
      
      console.log('Extracting audio from:', uri);
      
      // Return placeholder data
      return '';
    } catch (error) {
      console.error('Error extracting audio:', error);
      throw error;
    }
  }

  public getConfig(): Required<AudioProcessorConfig> {
    return { ...this.config };
  }
}

export const audioProcessor = new AudioProcessor();