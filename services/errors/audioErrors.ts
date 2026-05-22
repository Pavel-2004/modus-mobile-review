export enum AudioErrorType {
  MIC_PERMISSION_DENIED = 'MIC_PERMISSION_DENIED',
  MICROPHONE_IN_USE = 'MICROPHONE_IN_USE',
  AUDIO_SESSION_FAILED = 'AUDIO_SESSION_FAILED',
  AUDIO_RECORDING_FAILED = 'AUDIO_RECORDING_FAILED',
  AUDIO_STREAM_INTERRUPTED = 'AUDIO_STREAM_INTERRUPTED',
  AUDIO_FORMAT_INVALID = 'AUDIO_FORMAT_INVALID',
  NOT_CONNECTED = 'NOT_CONNECTED',
  SESSION_NOT_ACTIVE = 'SESSION_NOT_ACTIVE',
  WS_CONNECTION_FAILED = 'WS_CONNECTION_FAILED',
  WS_DISCONNECTED = 'WS_DISCONNECTED',
  WS_TIMEOUT = 'WS_TIMEOUT',
  AUDIO_DATA_CORRUPTED = 'AUDIO_DATA_CORRUPTED',
  UNKNOWN_ERROR = 'UNKNOWN_ERROR',
}

export interface AudioError {
  type: AudioErrorType;
  message: string;
  recoverable: boolean;
}

export type AudioErrorAction = 'continue' | 'restart';

export interface AudioErrorDisplayConfig {
  title: string;
  message: string;
  action: AudioErrorAction;
}

const DEFAULT_DISPLAY: AudioErrorDisplayConfig = {
  title: 'Something went wrong',
  message: 'An unexpected error occurred. You can continue using the app.',
  action: 'continue',
};

function configForConnection(type: AudioErrorType): AudioErrorDisplayConfig {
  const title = 'Connection problem';
  const message =
    type === AudioErrorType.NOT_CONNECTED
      ? 'Not connected to server. Retry connection.'
      : 'Connection was lost. Retry connection.';
  return { title, message, action: 'restart' };
}

function configForRecording(recoverable: boolean): AudioErrorDisplayConfig {
  if (recoverable) {
    return {
      title: 'Recording issue',
      message: 'Recording failed. Please try again.',
      action: 'continue',
    };
  }
  return {
    title: 'Recording error',
    message: 'Recording cannot continue. Restart the conversation to try again.',
    action: 'restart',
  };
}

/** Map error type (and recoverable where relevant) to user-facing title, message, and action. */
export function getDisplayConfig(error: AudioError): AudioErrorDisplayConfig {
  const { type, message: rawMessage, recoverable } = error;

  switch (type) {
    case AudioErrorType.MIC_PERMISSION_DENIED:
      return {
        title: 'Microphone access required',
        message: 'To transcribe your meeting, this app needs microphone access. Tap "Open Settings" to enable it, then try Start again.',
        action: 'continue',
      };
    case AudioErrorType.MICROPHONE_IN_USE:
      return {
        title: 'Microphone in use',
        message: rawMessage || 'Another app may be using the microphone. Close it and try again.',
        action: recoverable ? 'continue' : 'restart',
      };
    case AudioErrorType.AUDIO_RECORDING_FAILED:
      return configForRecording(recoverable);
    case AudioErrorType.AUDIO_SESSION_FAILED:
    case AudioErrorType.AUDIO_STREAM_INTERRUPTED:
      return recoverable
        ? { title: 'Audio interrupted', message: rawMessage || 'Audio was interrupted. You can try again.', action: 'continue' }
        : { title: 'Recording stopped', message: rawMessage || 'Recording stopped unexpectedly. Restart the conversation to continue.', action: 'restart' };
    case AudioErrorType.AUDIO_FORMAT_INVALID:
    case AudioErrorType.AUDIO_DATA_CORRUPTED:
      return { title: 'Audio error', message: rawMessage || 'There was a problem with the audio. Try again.', action: recoverable ? 'continue' : 'restart' };
    case AudioErrorType.NOT_CONNECTED:
    case AudioErrorType.WS_CONNECTION_FAILED:
    case AudioErrorType.WS_DISCONNECTED:
    case AudioErrorType.WS_TIMEOUT:
      return configForConnection(type);
    case AudioErrorType.SESSION_NOT_ACTIVE:
      return { title: 'Session inactive', message: rawMessage || 'The session is no longer active. Restart the conversation.', action: 'restart' };
    case AudioErrorType.UNKNOWN_ERROR:
    default:
      return {
        title: DEFAULT_DISPLAY.title,
        message: rawMessage?.trim() ? rawMessage : DEFAULT_DISPLAY.message,
        action: recoverable ? 'continue' : 'restart',
      };
  }
}

/** Parse a string payload (JSON or plain) into AudioError. Returns null if invalid. */
export function parseAudioError(payload: string): AudioError | null {
  if (!payload || typeof payload !== 'string') return null;
  const trimmed = payload.trim();
  if (!trimmed) return null;

  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (
      parsed &&
      typeof parsed === 'object' &&
      'type' in parsed &&
      'message' in parsed &&
      typeof (parsed as AudioError).message === 'string'
    ) {
      const type = (parsed as AudioError).type;
      const recoverable = typeof (parsed as AudioError).recoverable === 'boolean' ? (parsed as AudioError).recoverable : true;
      if (Object.values(AudioErrorType).includes(type)) {
        return {
          type,
          message: (parsed as AudioError).message,
          recoverable,
        };
      }
    }
  } catch {
    // Not JSON or invalid shape
  }
  return null;
}

/** Build a fallback AudioError for plain-string errors (e.g. from WebSocket message.error). */
export function fallbackAudioError(rawMessage: string): AudioError {
  return {
    type: AudioErrorType.UNKNOWN_ERROR,
    message: rawMessage || DEFAULT_DISPLAY.message,
    recoverable: true,
  };
}
