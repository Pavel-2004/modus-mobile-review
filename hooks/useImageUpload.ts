/**
 * useImageUpload - Isolated hook for picking an image from the gallery and uploading to backend.
 * Handles permissions, picker flow, and upload. Designed for MeetingNotepad.
 */

import { meetingApi } from '@/api/meetingApi';
import { showAppAlert } from '@/components/ui/AppAlert';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { ImageIcon } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { Alert, Linking, Platform } from 'react-native';

export interface UseImageUploadOptions {
  meetingId?: string | null;
  onSuccess?: (urls: string[]) => void;
  onError?: (error: Error) => void;
  maxImages?: number;
  currentCount?: number;
}

export interface UseImageUploadResult {
  pickAndUpload: () => Promise<void>;
  pickFromCamera: () => Promise<void>;
  isUploading: boolean;
  error: Error | null;
}

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

function isAllowedMimeType(mimeType: string | undefined): boolean {
  if (!mimeType) return false;
  return ALLOWED_MIME_TYPES.some((t) => mimeType.toLowerCase().includes(t));
}

/**
 * Reads an image URI and returns base64 data URL (data:image/...;base64,...).
 */
async function uriToBase64(uri: string, mimeType?: string): Promise<string> {
  const base64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const mime = mimeType && isAllowedMimeType(mimeType) ? mimeType : 'image/jpeg';
  return `data:${mime};base64,${base64}`;
}

export function useImageUpload({
  meetingId,
  onSuccess,
  onError,
  maxImages = 5,
  currentCount = 0,
}: UseImageUploadOptions): UseImageUploadResult {
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const pickAndUpload = useCallback(async () => {
    setError(null);

    try {
      // 1. Request permission
      const { status: existingStatus } = await ImagePicker.getMediaLibraryPermissionsAsync();
      let finalStatus = existingStatus;

      if (existingStatus !== ImagePicker.PermissionStatus.GRANTED) {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        finalStatus = status;

        if (finalStatus !== ImagePicker.PermissionStatus.GRANTED) {
          Alert.alert(
            'Permission required',
            'We need gallery access to add images to your notes. You can enable it in Settings.',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) },
            ]
          );
          return;
        }
      }

      const slotsLeft = Math.max(0, maxImages - currentCount);
      if (slotsLeft === 0) return;

      // 2. Launch image library (multiple selection, max slotsLeft from gallery)
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        allowsMultipleSelection: true,
        selectionLimit: slotsLeft,
        quality: 0.9,
      });

      if (result.canceled || !result.assets?.length) return;

      const assets = result.assets.slice(0, slotsLeft);
      if (assets.length === 0) return;

      setIsUploading(true);
      const urls: string[] = [];

      for (const asset of assets) {
        if (!asset?.uri) continue;
        const mimeType = asset.mimeType ?? (Platform.OS === 'ios' ? 'image/jpeg' : undefined);
        const base64 = await uriToBase64(asset.uri, mimeType);
        const { url } = await meetingApi.uploadImage(base64, meetingId ?? undefined);
        urls.push(url);
      }

      if (urls.length > 0) {
        onSuccess?.(urls);
      }
    } catch (err) {
      const e = err instanceof Error ? err : new Error(String(err));
      setError(e);
      onError?.(e);
      const message = e.message || 'Could not upload the image. Please verify the format is compatible (JPEG, PNG, GIF, WebP) and try again.';
      showAppAlert('Error uploading image', message, [{ text: 'OK' }], {
        icon: React.createElement(ImageIcon, { size: 44, color: '#FFFFFF' }),
      });
    } finally {
      setIsUploading(false);
    }
  }, [meetingId, onSuccess, onError, maxImages, currentCount]);

  const pickFromCamera = useCallback(async () => {
    setError(null);

    try {
      const { status: existingStatus } = await ImagePicker.getCameraPermissionsAsync();
      let finalStatus = existingStatus;

      if (existingStatus !== ImagePicker.PermissionStatus.GRANTED) {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        finalStatus = status;

        if (finalStatus !== ImagePicker.PermissionStatus.GRANTED) {
          Alert.alert(
            'Permission required',
            'We need camera access to take a photo for your notes. You can enable it in Settings.',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) },
            ]
          );
          return;
        }
      }

      const slotsLeft = Math.max(0, maxImages - currentCount);
      if (slotsLeft === 0) return;

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.9,
      });

      if (result.canceled || !result.assets?.length || !result.assets[0]?.uri) return;

      const asset = result.assets[0];
      setIsUploading(true);

      const mimeType = asset.mimeType ?? (Platform.OS === 'ios' ? 'image/jpeg' : undefined);
      const base64 = await uriToBase64(asset.uri, mimeType);
      const { url } = await meetingApi.uploadImage(base64, meetingId ?? undefined);

      if (url) {
        onSuccess?.([url]);
      }
    } catch (err) {
      const e = err instanceof Error ? err : new Error(String(err));
      setError(e);
      onError?.(e);
      const message = e.message || 'Could not upload the photo. Please try again.';
      showAppAlert('Error uploading image', message, [{ text: 'OK' }], {
        icon: React.createElement(ImageIcon, { size: 44, color: '#FFFFFF' }),
      });
    } finally {
      setIsUploading(false);
    }
  }, [meetingId, onSuccess, onError, maxImages, currentCount]);

  return { pickAndUpload, pickFromCamera, isUploading, error };
}
