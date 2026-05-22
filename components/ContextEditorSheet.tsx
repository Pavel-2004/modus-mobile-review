/**
 * ContextEditorSheet — create/edit context form in a bottom sheet (same deployment pattern as MeetingNotepad).
 * Visual styling matches the former Context tab modal (colors, typography, inputs, primary CTA).
 */

import { AppText } from '@/components/ui/AppText';
import { AppTextInput } from '@/components/ui/AppTextInput';
import { useTranslation } from '@/hooks/useTranslation';
import { Ionicons } from '@expo/vector-icons';
import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type ContextEditorMode = 'create' | 'edit';

export interface ContextEditorSheetProps {
  visible: boolean;
  mode: ContextEditorMode;
  editTimestamp?: string;
  editOriginalName?: string;
  name: string;
  description: string;
  textContent: string;
  onChangeName: (v: string) => void;
  onChangeDescription: (v: string) => void;
  onChangeTextContent: (v: string) => void;
  onClose: () => void;
  onSubmit: () => void;
  isSubmitting: boolean;
}

export function ContextEditorSheet({
  visible,
  mode,
  editTimestamp,
  editOriginalName,
  name,
  description,
  textContent,
  onChangeName,
  onChangeDescription,
  onChangeTextContent,
  onClose,
  onSubmit,
  isSubmitting,
}: ContextEditorSheetProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const skipNextSheetClosedRef = useRef(false);
  const sheetRef = useRef<React.ComponentRef<typeof BottomSheet>>(null);
  const visibleRef = useRef(visible);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    visibleRef.current = visible;
  }, [visible]);

  /** Second snap below full screen so the sheet does not collide with system UI at the top. */
  const snapPoints = useMemo(() => ['45%', '95%'], []);

  /** Same as iOS: `interactive` lifts the sheet with the keyboard; `restore` returns position when keyboard hides. */
  const sheetKeyboardBehavior = 'interactive' as const;
  const sheetKeyboardBlurBehavior = 'restore' as const;

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates.height);
      /* Android: force max snap when keyboard opens so the sheet sits at the top detent while the keyboard animation runs (matches “sube al tope” behavior). */
      if (Platform.OS === 'android' && visibleRef.current) {
        requestAnimationFrame(() => {
          sheetRef.current?.expand();
        });
      }
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const primaryLabel =
    mode === 'create' ? t('context.createContext') : t('context.saveChanges');

  const handleClose = useCallback(() => {
    Keyboard.dismiss();
    skipNextSheetClosedRef.current = true;
    sheetRef.current?.forceClose();
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (visible) {
      skipNextSheetClosedRef.current = false;
      return;
    }
    skipNextSheetClosedRef.current = true;
    sheetRef.current?.close();
  }, [visible]);

  const handleSheetChange = useCallback(
    (index: number) => {
      if (index !== -1) return;
      Keyboard.dismiss();
      if (skipNextSheetClosedRef.current) {
        skipNextSheetClosedRef.current = false;
        return;
      }
      onClose();
    },
    [onClose]
  );

  return (
    <View style={{ flex: 1 }}>
      {/* bottomInset 0: tab host ends at tab bar; topInset: respect status bar / notch / Android cutout when sheet is expanded */}
      <BottomSheet
        ref={sheetRef}
        index={visible ? 1 : -1}
        snapPoints={snapPoints}
        /* Android: content pan competes with BottomSheetScrollView; keep sheet drag on handle only so inner scroll works. iOS: default (true) unchanged. */
        enableContentPanningGesture={Platform.OS === 'ios'}
        enablePanDownToClose
        onChange={handleSheetChange}
        backgroundStyle={styles.sheetBackground}
        handleIndicatorStyle={styles.handleIndicator}
        topInset={insets.top - 38}
        bottomInset={0}
        keyboardBehavior={sheetKeyboardBehavior}
        keyboardBlurBehavior={sheetKeyboardBlurBehavior}
        /* adjustResize fights interactive keyboard motion on many Android devices; adjustPan matches gorhom default and keeps scroll + sheet lift working together */
        android_keyboardInputMode="adjustPan"
      >
        <View style={styles.sheetBody}>
          <View
            style={[styles.closeRowAbsolute, { right: 16 + insets.right }]}
            pointerEvents="box-none"
          >
            <TouchableOpacity
              onPress={handleClose}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              style={styles.closeBtnTouch}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
            >
              <Ionicons name="close" size={24} color="#ffffff" />
            </TouchableOpacity>
          </View>
          <BottomSheetScrollView
            style={styles.scroll}
            contentContainerStyle={[
              {
                /* Handle + close row; topInset on BottomSheet clears status bar / notch; horizontal insets for curved edges */
                paddingLeft: 16 + insets.left,
                paddingRight: 16 + insets.right,
                paddingTop: 40,
                paddingBottom:
                  Platform.OS === 'ios'
                    ? 12 +
                      keyboardHeight +
                      (keyboardHeight > 0 ? 24 : 0)
                    : 12 +
                      insets.bottom +
                      keyboardHeight +
                      (keyboardHeight > 0 ? 24 : 0),
              },
            ]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={
              Platform.OS === 'android' ? 'on-drag' : 'interactive'
            }
            nestedScrollEnabled={Platform.OS === 'android'}
            scrollEnabled
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.sheetInner}>
            <View style={styles.card}>
              <AppText style={styles.formHeaderTitle}>
                {mode === 'edit' ? t('context.editContextTitle') : t('context.addContextTitle')}
              </AppText>

              <AppText style={styles.subtitle}>{t('context.editorSubtitle')}</AppText>

            {mode === 'edit' && editOriginalName ? (
              <AppText style={styles.editMeta} numberOfLines={1}>
                {editOriginalName}
                {editTimestamp ? ` · ${editTimestamp}` : ''}
              </AppText>
            ) : null}

            <View style={styles.fieldBlock}>
              <AppText style={styles.labelInputText}>{t('context.contextNameRequiredLabel')}</AppText>
              <AppTextInput
                style={styles.formInput}
                placeholder={t('context.enterContextName')}
                placeholderTextColor="#7A7A7A"
                value={name}
                onChangeText={onChangeName}
                autoFocus={visible}
              />
            </View>

            <View style={styles.fieldBlock}>
              <AppText style={styles.labelInputText}>{t('context.contextDetailsRequiredLabel')}</AppText>
              <AppTextInput
                style={[styles.formInput, styles.formTextarea]}
                placeholder={t('context.pasteContextDetails')}
                placeholderTextColor="#7A7A7A"
                value={textContent}
                onChangeText={onChangeTextContent}
                multiline
                numberOfLines={5}
                textAlignVertical="top"
              />
            </View>

            <View style={styles.fieldBlock}>
              <AppText style={styles.labelInputText}>
                {t('context.description')}{' '}
                <AppText style={styles.labelOptional}>({t('common.optional')})</AppText>
              </AppText>
              <AppTextInput
                style={styles.formInput}
                placeholder={t('context.briefDescription')}
                placeholderTextColor="#7A7A7A"
                value={description}
                onChangeText={onChangeDescription}
              />
            </View>

            <TouchableOpacity
              style={[styles.formButton, styles.formPrimaryButton]}
              onPress={onSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <ActivityIndicator color="#175E5C" />
              ) : (
                <AppText style={styles.formPrimaryText}>{primaryLabel}</AppText>
              )}
            </TouchableOpacity>
            </View>
          </View>
          </BottomSheetScrollView>
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  sheetBackground: {
    backgroundColor: '#0A0A0A',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  handleIndicator: {
    backgroundColor: 'rgba(255,255,255,0.3)',
    width: 40,
  },
  sheetBody: {
    flex: 1,
  },
  closeRowAbsolute: {
    position: 'absolute',
    top: 2,
    right: 16,
    zIndex: 20,
    bottom: 16,
  },
  scroll: {
    flex: 1,
    minHeight: 0,
  },
  sheetInner: {
    position: 'relative',
  },
  closeBtnTouch: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingTop: 0,
    paddingBottom: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    backgroundColor: '#0A0A0A',
    borderWidth: 1,
    borderColor: '#2D3339',
    borderRadius: 20,
    padding: 16,
    gap: 12,
  },
  formHeaderTitle: {
    textAlign: 'left',
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '700',
    fontFamily: 'Outfit-Bold',
    marginTop: 0,
    marginBottom: 0,
  },
  subtitle: {
    color: '#EBF4F6',
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: -0.4,
  },
  editMeta: {
    color: '#9CA7B3',
    fontSize: 12,
    marginTop: -4,
  },
  fieldBlock: {
    gap: 12,
    marginTop: 0,
  },
  labelInputText: {
    color: '#EBF4F6',
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 20,
    letterSpacing: -0.4,
  },
  labelOptional: {
    color: '#9CA7B3',
    fontWeight: '300',
    fontSize: 12,
  },
  formInput: {
    borderRadius: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    color: '#ffffff',
    fontSize: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: 'Outfit-Regular',
  },
  formTextarea: {
    textAlignVertical: 'top',
    minHeight: 120,
  },
  formButton: {
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  formPrimaryButton: {
    backgroundColor: '#F2F2F7',
    borderColor: 'transparent',
  },
  formPrimaryText: {
    color: '#175E5C',
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 20,
    fontFamily: 'Outfit-Bold',
    paddingVertical: 3.5,
  },
});
