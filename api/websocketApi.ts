import { authApi } from './authApi';

export const WS_BASE_URL = 'wss://modus-backend.onrender.com/ws';
//export const WS_BASE_URL = 'ws://localhost:3000/ws';

export interface WebSocketMessage {
  type: string;
  data?: any;
}

export interface WebSocketConfig {
  onOpen?: () => void;
  onMessage?: (message: WebSocketMessage) => void;
  onError?: (error: Event) => void;
  onClose?: (event: CloseEvent) => void;
}

export class WebSocketApi {
  private ws: WebSocket | null = null;
  private baseUrl: string;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000;

  constructor(baseUrl: string = WS_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  // Connect to WebSocket
  async connect(config: WebSocketConfig = {}): Promise<void> {
    try {
      const token = await authApi.getToken();
      if (!token) {
        throw new Error('No authentication token found');
      }

      console.log('Attempting to connect to WebSocket:', this.baseUrl);
      
      this.ws = new WebSocket(this.baseUrl);
      
      this.ws.onopen = () => {
        console.log('WebSocket connected');
        this.reconnectAttempts = 0;
        config.onOpen?.();
      };

      this.ws.onmessage = (event) => {
        try {
          const message: WebSocketMessage = JSON.parse(event.data);
          config.onMessage?.(message);
        } catch (error) {
          console.error('Failed to parse WebSocket message:', error);
        }
      };

      this.ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        config.onError?.(error);
      };

      this.ws.onclose = (event) => {
        console.log('WebSocket closed:', event.code, event.reason);
        config.onClose?.(event);
        
        // Attempt to reconnect if not a normal closure
        if (event.code !== 1000 && this.reconnectAttempts < this.maxReconnectAttempts) {
          this.attemptReconnect(config);
        }
      };

    } catch (error) {
      console.error('WebSocket connection failed:', error);
      throw error;
    }
  }

  // Send message through WebSocket
  send(message: WebSocketMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    } else {
      console.warn('WebSocket is not connected');
    }
  }

  // Close WebSocket connection
  close(): void {
    if (this.ws) {
      this.ws.close(1000, 'Normal closure');
      this.ws = null;
    }
  }

  // Check if WebSocket is connected
  isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  // Attempt to reconnect
  private attemptReconnect(config: WebSocketConfig): void {
    this.reconnectAttempts++;
    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);
    
    console.log(`Attempting to reconnect in ${delay}ms (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})`);
    
    setTimeout(() => {
      this.connect(config);
    }, delay);
  }
}

// Create and export a singleton instance
export const websocketApi = new WebSocketApi();

// Export the class for testing or custom instances
export default WebSocketApi;
