/**
 * useHandwrittenNotesUpload - Camera/gallery picker with upload + transcription.
 * Shows native action sheet (Take Photo / Choose from Gallery), requests permissions,
 * uploads with transcribe, and returns url + transcribedText or noReadableText.
 * Format: JPEG/PNG supported on both Android and iOS via expo-image-picker.
 */

import { useCallback, useState } from 'react';
import { ActionSheetIOS, Alert, Linking, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { meetingApi } from '@/api/meetingApi';

export interface UseHandwrittenNotesUploadOptions {
  meetingId?: string | null;
  onSuccess?: (result: {
    url: string;
    transcribedText?: string;
    shortDescription?: string;
    noReadableText?: boolean;
  }) => void;
  onError?: (error: Error) => void;
}

export interface UseHandwrittenNotesUploadResult {
  pickCameraOrGallery: () => void;
  /** Gallery-only (paperclip / attach) — same upload + transcribe pipeline as choosing gallery from the sheet */
  pickGalleryOnly: () => void;
  isUploading: boolean;
}

const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

function isAllowedMime(mime?: string): boolean {
  return !!mime && ALLOWED_MIME.some((t) => mime.toLowerCase().includes(t));
}

async function uriToBase64(uri: string, mimeType?: string): Promise<string> {
  const base64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const mime = mimeType && isAllowedMime(mimeType) ? mimeType : 'image/jpeg';
  return `data:${mime};base64,${base64}`;
}

export function useHandwrittenNotesUpload({
  meetingId,
  onSuccess,
  onError,
}: UseHandwrittenNotesUploadOptions): UseHandwrittenNotesUploadResult {
  const [isUploading, setIsUploading] = useState(false);

  const runFromCamera = useCallback(async () => {
    try {
      console.log('[Take Photo] runFromCamera started');
      const { status: existing } = await ImagePicker.getCameraPermissionsAsync();
      const statusLabel =
        existing === ImagePicker.PermissionStatus.GRANTED
          ? 'GRANTED'
          : existing === ImagePicker.PermissionStatus.DENIED
            ? 'DENIED'
            : existing === ImagePicker.PermissionStatus.UNDETERMINED
              ? 'UNDETERMINED'
              : String(existing);
      console.log('[Take Photo] camera permission (existing):', statusLabel);

      let final = existing;
      if (existing !== ImagePicker.PermissionStatus.GRANTED) {
        console.log('[Take Photo] requesting camera permission...');
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        final = status;
        const finalLabel =
          final === ImagePicker.PermissionStatus.GRANTED
            ? 'GRANTED'
            : final === ImagePicker.PermissionStatus.DENIED
              ? 'DENIED'
              : final === ImagePicker.PermissionStatus.UNDETERMINED
                ? 'UNDETERMINED'
                : String(final);
        console.log('[Take Photo] camera permission (after request):', finalLabel);
        if (final !== ImagePicker.PermissionStatus.GRANTED) {
          Alert.alert(
            'Permission required',
            'We need camera access to take photos of your notes. You can enable it in Settings.',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) },
            ]
          );
          return;
        }
      }

      console.log('[Take Photo] launching camera...');
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.9,
      });

      console.log('[Take Photo] camera result:', {
        canceled: result.canceled,
        assetCount: result.assets?.length ?? 0,
        firstUri: result.assets?.[0]?.uri ? 'present' : 'missing',
      });

      if (result.canceled || !result.assets?.[0]?.uri) return;

      const asset = result.assets[0];
      const mime = asset.mimeType ?? (Platform.OS === 'ios' ? 'image/jpeg' : 'image/jpeg');
      console.log('[Take Photo] reading file and uploading...');
      const base64 = await uriToBase64(asset.uri, mime);

      setIsUploading(true);
      try {
        const data = await meetingApi.uploadImageWithTranscribe(base64, {
          meetingId: meetingId ?? undefined,
          transcribe: true,
        });
        if (data.url) {
          onSuccess?.({
            url: data.url,
            transcribedText: data.transcribedText,
            shortDescription: data.shortDescription,
            noReadableText: data.noReadableText,
          });
        }
      } catch (err) {
        const e = err instanceof Error ? err : new Error(String(err));
        onError?.(e);
      } finally {
        setIsUploading(false);
      }
    } catch (err) {
      console.error('[Take Photo] runFromCamera error:', err);
      if (err instanceof Error) {
        console.error('[Take Photo] error message:', err.message);
        console.error('[Take Photo] error stack:', err.stack);
      }
      const e = err instanceof Error ? err : new Error(String(err));
      onError?.(e);
    }
  }, [meetingId, onSuccess, onError]);

  const runFromGallery = useCallback(async () => {
    try {
      console.log('[Gallery] runFromGallery started');
      const { status: existing } = await ImagePicker.getMediaLibraryPermissionsAsync();
      const statusLabel =
        existing === ImagePicker.PermissionStatus.GRANTED
          ? 'GRANTED'
          : existing === ImagePicker.PermissionStatus.DENIED
            ? 'DENIED'
            : existing === ImagePicker.PermissionStatus.UNDETERMINED
              ? 'UNDETERMINED'
              : String(existing);
      console.log('[Gallery] media library permission (existing):', statusLabel);

      let final = existing;
      if (existing !== ImagePicker.PermissionStatus.GRANTED) {
        console.log('[Gallery] requesting media library permission...');
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        final = status;
        const finalLabel =
          final === ImagePicker.PermissionStatus.GRANTED
            ? 'GRANTED'
            : final === ImagePicker.PermissionStatus.DENIED
              ? 'DENIED'
              : final === ImagePicker.PermissionStatus.UNDETERMINED
                ? 'UNDETERMINED'
                : String(final);
        console.log('[Gallery] media library permission (after request):', finalLabel);
        if (final !== ImagePicker.PermissionStatus.GRANTED) {
          Alert.alert(
            'Permission required',
            'We need gallery access to select images. You can enable it in Settings.',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) },
            ]
          );
          return;
        }
      }

      console.log('[Gallery] launching image library...');
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.9,
      });

      console.log('[Gallery] library result:', {
        canceled: result.canceled,
        assetCount: result.assets?.length ?? 0,
        firstUri: result.assets?.[0]?.uri ? 'present' : 'missing',
      });

      if (result.canceled || !result.assets?.[0]?.uri) return;

      const asset = result.assets[0];
      const mime = asset.mimeType ?? (Platform.OS === 'ios' ? 'image/jpeg' : 'image/jpeg');
      const base64 = await uriToBase64(asset.uri, mime);

      setIsUploading(true);
      try {
        const data = await meetingApi.uploadImageWithTranscribe(base64, {
          meetingId: meetingId ?? undefined,
          transcribe: true,
        });
        if (data.url) {
          onSuccess?.({
            url: data.url,
            transcribedText: data.transcribedText,
            shortDescription: data.shortDescription,
            noReadableText: data.noReadableText,
          });
        }
      } catch (err) {
        const e = err instanceof Error ? err : new Error(String(err));
        onError?.(e);
      } finally {
        setIsUploading(false);
      }
    } catch (err) {
      console.error('[Gallery] runFromGallery error:', err);
      if (err instanceof Error) {
        console.error('[Gallery] error message:', err.message);
        console.error('[Gallery] error stack:', err.stack);
      }
      const e = err instanceof Error ? err : new Error(String(err));
      onError?.(e);
    }
  }, [meetingId, onSuccess, onError]);

  const pickCameraOrGallery = useCallback(() => {
    console.log('[Take Photo] pickCameraOrGallery opened');
    if (Platform.OS === 'ios' && ActionSheetIOS.showActionSheetWithOptions) {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Cancel', 'Take photo', 'Choose from gallery'],
          cancelButtonIndex: 0,
        },
        (index) => {
          console.log('[Take Photo] action sheet selection index:', index);
          if (index === 1) {
            console.log('[Take Photo] user chose Take photo');
            runFromCamera();
          } else if (index === 2) {
            console.log('[Take Photo] user chose Choose from gallery');
            runFromGallery();
          }
        }
      );
    } else {
      Alert.alert(
        'Add image',
        'How would you like to add the image of your notes?',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Take photo', onPress: () => { console.log('[Take Photo] user chose Take photo'); runFromCamera(); } },
          { text: 'Choose from gallery', onPress: () => { console.log('[Take Photo] user chose Choose from gallery'); runFromGallery(); } },
        ]
      );
    }
  }, [runFromCamera, runFromGallery]);

  return { pickCameraOrGallery, pickGalleryOnly: runFromGallery, isUploading };
}
