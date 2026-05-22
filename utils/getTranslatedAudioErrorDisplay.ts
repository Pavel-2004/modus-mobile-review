import type { AudioError } from '@/services/errors/audioErrors';
import { AudioErrorType } from '@/services/errors/audioErrors';

export type AudioErrorAction = 'continue' | 'restart';

export interface TranslatedAudioDisplay {
  title: string;
  message: string;
  action: AudioErrorAction;
}

/**
 * User-facing copy for audio/WebSocket errors. Keeps `rawMessage` from the server when present.
 */
export function getTranslatedAudioErrorDisplay(
  error: AudioError,
  t: (key: string, options?: Record<string, unknown>) => string
): TranslatedAudioDisplay {
  const { type, message: rawMessage, recoverable } = error;

  switch (type) {
    case AudioErrorType.MIC_PERMISSION_DENIED:
      return {
        title: t('alerts.microphoneAccessRequired'),
        message: t('alerts.micPermissionDeniedDetail'),
        action: 'continue',
      };
    case AudioErrorType.MICROPHONE_IN_USE:
      return {
        title: t('alerts.microphoneInUse'),
        message: rawMessage?.trim() ? rawMessage : t('alerts.microphoneInUseHint'),
        action: recoverable ? 'continue' : 'restart',
      };
    case AudioErrorType.AUDIO_RECORDING_FAILED:
      if (recoverable) {
        return {
          title: t('alerts.recordingIssue'),
          message: t('alerts.recordingFailedRetry'),
          action: 'continue',
        };
      }
      return {
        title: t('alerts.recordingErrorTitle'),
        message: t('alerts.recordingCannotContinue'),
        action: 'restart',
      };
    case AudioErrorType.AUDIO_SESSION_FAILED:
    case AudioErrorType.AUDIO_STREAM_INTERRUPTED:
      if (recoverable) {
        return {
          title: t('alerts.audioInterrupted'),
          message: rawMessage?.trim() ? rawMessage : t('alerts.audioInterruptedHint'),
          action: 'continue',
        };
      }
      return {
        title: t('alerts.recordingStopped'),
        message: rawMessage?.trim() ? rawMessage : t('alerts.recordingStoppedHint'),
        action: 'restart',
      };
    case AudioErrorType.AUDIO_FORMAT_INVALID:
    case AudioErrorType.AUDIO_DATA_CORRUPTED:
      return {
        title: t('alerts.audioError'),
        message: rawMessage?.trim() ? rawMessage : t('alerts.audioProblemHint'),
        action: recoverable ? 'continue' : 'restart',
      };
    case AudioErrorType.NOT_CONNECTED:
      return {
        title: t('alerts.connectionProblem'),
        message: t('alerts.notConnectedDetail'),
        action: 'restart',
      };
    case AudioErrorType.WS_CONNECTION_FAILED:
    case AudioErrorType.WS_DISCONNECTED:
    case AudioErrorType.WS_TIMEOUT:
      return {
        title: t('alerts.connectionProblem'),
        message: t('alerts.connectionLostDetail'),
        action: 'restart',
      };
    case AudioErrorType.SESSION_NOT_ACTIVE:
      return {
        title: t('alerts.sessionInactive'),
        message: rawMessage?.trim() ? rawMessage : t('alerts.sessionInactiveHint'),
        action: 'restart',
      };
    case AudioErrorType.UNKNOWN_ERROR:
    default:
      return {
        title: t('alerts.somethingWentWrong'),
        message: rawMessage?.trim() ? rawMessage : t('alerts.unexpectedErrorDetail'),
        action: recoverable ? 'continue' : 'restart',
      };
  }
}
