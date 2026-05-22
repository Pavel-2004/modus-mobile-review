export interface TranscriptData {
  text: string;
  message_type: 'PartialTranscript' | 'FinalTranscript';
  audio_start?: number;
  audio_end?: number;
  confidence?: number;
  words?: Array<{
    text: string;
    start: number;
    end: number;
    confidence: number;
  }>;
}

// FIXED: Updated to match server message format
export interface WebSocketMessage {
  type: 'session_opened' | 'partial_transcript' | 'final_transcript' | 'session_closed' | 'error' | 'stopped';
  message?: string;
  sessionId?: string;
  speaker?: string;
  text?: string;
  confidence?: number;
  timestamp?: string;
  error?: string;
  code?: number;
  reason?: string;
}

export class WebSocketService {
  private ws: WebSocket | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000;
  private isConnecting = false;

  // Event handlers
  public onOpen?: () => void;
  public onClose?: () => void;
  public onError?: (error: Event) => void;

  public onFinalTranscript?: (transcript: { speaker: string; text: string; confidence: number; timestamp: string }) => void;
  public onSessionOpened?: (sessionId: string) => void;
  public onSessionClosed?: () => void;

  constructor(private serverUrl: string) {}

  public connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        resolve();
        return;
      }

      if (this.isConnecting) {
        reject(new Error('Connection attempt already in progress'));
        return;
      }

      this.isConnecting = true;

      try {
        // FIXED: Connect directly to server without /realtime endpoint
        this.ws = new WebSocket(this.serverUrl);

        this.ws.onopen = () => {
          console.log('WebSocket connected');
          this.isConnecting = false;
          this.reconnectAttempts = 0;
          this.onOpen?.();
          resolve();
        };

        this.ws.onmessage = (event) => {
          try {
            const message: WebSocketMessage = JSON.parse(event.data);
            this.handleMessage(message);
          } catch (error) {
            console.error('Failed to parse WebSocket message:', error);
          }
        };

        this.ws.onclose = () => {
          console.log('WebSocket disconnected');
          this.isConnecting = false;
          this.ws = null;
          this.onClose?.();
          this.attemptReconnect();
        };

        this.ws.onerror = (error) => {
          console.error('WebSocket error:', error);
          this.isConnecting = false;
          this.onError?.(error);
          reject(error);
        };
      } catch (error) {
        this.isConnecting = false;
        reject(error);
      }
    });
  }

  public disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  // FIXED: Updated to match server expected format
  public startTranscription(options?: { speakersExpected?: number }): void {
    this.sendMessage({
      type: 'start',
      speakersExpected: options?.speakersExpected || 2
    });
  }

  public stopTranscription(): void {
    this.sendMessage({
      type: 'stop'
    });
  }

  // FIXED: Send binary data directly for audio
  public sendAudioData(audioData: Uint8Array): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(audioData);
    } else {
      console.warn('WebSocket not connected, audio data not sent');
    }
  }

  private sendMessage(message: any): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    } else {
      console.warn('WebSocket not connected, message not sent:', message.type);
    }
  }

  // FIXED: Updated to handle server message format
  private handleMessage(message: WebSocketMessage): void {
    switch (message.type) {
      case 'session_opened':
        console.log('Transcription session opened:', message.sessionId);
        if (message.sessionId) {
          this.onSessionOpened?.(message.sessionId);
        }
        break;



      case 'final_transcript':
        if (message.text && message.speaker && message.confidence !== undefined && message.timestamp) {
          this.onFinalTranscript?.({
            speaker: message.speaker,
            text: message.text,
            confidence: message.confidence,
            timestamp: message.timestamp
          });
        }
        break;

      case 'session_closed':
        console.log('Transcription session closed');
        this.onSessionClosed?.();
        break;

      case 'error':
        console.error('Server error:', message.error);
        break;

      case 'stopped':
        console.log('Transcription stopped');
        break;

      default:
        console.log('Unknown message type:', message);
    }
  }

  private attemptReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.log('Max reconnection attempts reached');
      return;
    }

    this.reconnectAttempts++;
    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);

    console.log(`Attempting to reconnect in ${delay}ms (attempt ${this.reconnectAttempts})`);

    setTimeout(() => {
      this.connect().catch((error) => {
        console.error('Reconnection failed:', error);
      });
    }, delay);
  }

  public isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }
}

// FIXED: Use correct port that matches server
const WS_SERVER_URL = 'wss://modus-backend.onrender.com/ws';

export const websocketService = new WebSocketService(WS_SERVER_URL);