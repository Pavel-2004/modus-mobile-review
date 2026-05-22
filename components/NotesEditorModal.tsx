/**
 * NotesEditorModal — full-screen notes editor modal.
 *
 * Keyboard avoidance via KeyboardAvoidingView (independent of bottom sheets).
 * Editor body: single WYSIWYG WebView (contenteditable); markdown conversion runs inside the WebView.
 * Optional OCR transcription blocks below when showCameraAction.
 * Markdown toolbar floats above the keyboard: RN Keyboard events plus WebView visualViewport inset (WKWebView).
 */

import { MarkdownNotesToolbarBar } from '@/components/NotesMarkdownKeyboardToolbar';
import {
  NotesWysiwygWebEditor,
  type NotesWysiwygWebEditorHandle,
} from '@/components/NotesWysiwygWebEditor';
import { AppText } from '@/components/ui/AppText';
import { useHandwrittenNotesUpload } from '@/hooks/useHandwrittenNotesUpload';
import { formatTranscriptionBlockHeading } from '@/utils/savedMeetingSuggestions';
import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  InteractionManager,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface NotesEditorModalProps {
  visible: boolean;
  value: string;
  onChangeText: (text: string) => void;
  onClose: () => void;
  placeholder?: string;
  title?: string;
  showCameraAction?: boolean;
  meetingId?: string | null;
  transcriptionValue?: string;
  onTranscriptionChange?: (text: string) => void;
  onImageUrlSuccess?: (url: string) => void;
  onImageTranscriptEntry?: (entry: {
    imageUrl: string;
    transcribedText: string;
    shortDescription?: string;
  }) => void;
}

export function NotesEditorModal({
  visible,
  value,
  onChangeText,
  onClose,
  placeholder = "Start writing your notes here — they'll be saved automatically.",
  title = 'Meeting Notes',
  showCameraAction = false,
  meetingId,
  transcriptionValue = '',
  onTranscriptionChange,
  onImageUrlSuccess,
  onImageTranscriptEntry,
}: NotesEditorModalProps) {
  const insets = useSafeAreaInsets();
  const wysiwygRef = useRef<NotesWysiwygWebEditorHandle>(null);
  /** Android: hidden TextInput opens IME; hand off to WebView after keyboardDidShow or rAF fallback */
  const androidImeKickstartRef = useRef<TextInput>(null);
  const scrollRef = useRef<ScrollView>(null);
  const [wysiwygSeed, setWysiwygSeed] = useState({ mountId: 0, markdown: '' });
  const [notesBodyFocused, setNotesBodyFocused] = useState(false);
  const [webKeyboardInset, setWebKeyboardInset] = useState(0);
  const [rnKeyboardHeight, setRnKeyboardHeight] = useState(0);
  const [formatState, setFormatState] = useState({
    bold: false,
    italic: false,
    h1: false,
    h2: false,
    bullet: false,
    ordered: false,
    task: false,
  });
  /** User tapped ✓ on markdown toolbar — hide bar until they focus the editor again */
  const [keyboardToolbarDismissed, setKeyboardToolbarDismissed] = useState(false);
  const transcriptionRef = useRef(transcriptionValue);
  const transcriptionScrollBaselineRef = useRef(0);
  const notesModalWasVisibleRef = useRef(false);

  useEffect(() => {
    transcriptionRef.current = transcriptionValue;
  }, [transcriptionValue]);

  type InlineBanner = 'success' | 'error' | null;
  const [inlineBanner, setInlineBanner] = useState<InlineBanner>(null);
  const [bannerErrorMessage, setBannerErrorMessage] = useState('');
  const bannerTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearBannerTimeout = useCallback(() => {
    if (bannerTimeoutRef.current) {
      clearTimeout(bannerTimeoutRef.current);
      bannerTimeoutRef.current = null;
    }
  }, []);

  const showSuccessBanner = useCallback(() => {
    setInlineBanner('success');
    clearBannerTimeout();
    bannerTimeoutRef.current = setTimeout(() => {
      setInlineBanner(null);
      bannerTimeoutRef.current = null;
    }, 2800);
  }, [clearBannerTimeout]);

  const handleUploadSuccess = useCallback(
    (result: {
      url: string;
      transcribedText?: string;
      shortDescription?: string;
      noReadableText?: boolean;
    }) => {
      onImageUrlSuccess?.(result.url);
      if (result.noReadableText) {
        return;
      }
      if (result.transcribedText?.trim()) {
        const blockTitle = result.shortDescription?.trim() || 'Transcribed notes';
        const blockContent = `${blockTitle}\n\n${result.transcribedText.trim()}`;
        const prev = transcriptionRef.current;
        const sep = prev?.trim() ? '\n\n---\n' : '';
        const newValue = prev + sep + blockContent;
        transcriptionRef.current = newValue;
        onTranscriptionChange?.(newValue);
        onImageTranscriptEntry?.({
          imageUrl: result.url,
          transcribedText: result.transcribedText.trim(),
          shortDescription: result.shortDescription?.trim(),
        });
        showSuccessBanner();
      }
    },
    [onImageUrlSuccess, onImageTranscriptEntry, onTranscriptionChange, showSuccessBanner]
  );

  const handleUploadError = useCallback(() => {
    setInlineBanner('error');
    setBannerErrorMessage('Upload failed');
    clearBannerTimeout();
    bannerTimeoutRef.current = setTimeout(() => {
      setInlineBanner(null);
      setBannerErrorMessage('');
      bannerTimeoutRef.current = null;
    }, 5000);
  }, [clearBannerTimeout]);

  useEffect(
    () => () => {
      clearBannerTimeout();
    },
    [clearBannerTimeout]
  );

  const { pickCameraOrGallery, isUploading } = useHandwrittenNotesUpload({
    meetingId,
    onSuccess: handleUploadSuccess,
    onError: handleUploadError,
  });

  useLayoutEffect(() => {
    if (!visible) {
      notesModalWasVisibleRef.current = false;
      return;
    }
    if (!notesModalWasVisibleRef.current) {
      setWysiwygSeed((s) => ({ mountId: s.mountId + 1, markdown: value }));
    }
    notesModalWasVisibleRef.current = true;
  }, [visible, value]);

  useEffect(() => {
    if (!visible) {
      setNotesBodyFocused(false);
      setWebKeyboardInset(0);
      setRnKeyboardHeight(0);
      setKeyboardToolbarDismissed(false);
      setFormatState({
        bold: false,
        italic: false,
        h1: false,
        h2: false,
        bullet: false,
        ordered: false,
        task: false,
      });
      if (Platform.OS === 'android') {
        androidImeKickstartRef.current?.blur();
      }
    }
  }, [visible]);

  const handleNotesBodyFocusChange = useCallback((focused: boolean) => {
    setNotesBodyFocused(focused);
    if (focused) {
      setKeyboardToolbarDismissed(false);
    }
  }, []);

  useEffect(() => {
    if (!visible) return;
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, (e) => {
      setRnKeyboardHeight(e.endCoordinates.height);
    });
    const hide = Keyboard.addListener(hideEvt, () => {
      setRnKeyboardHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    transcriptionScrollBaselineRef.current = transcriptionValue?.length ?? 0;
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const len = transcriptionValue?.length ?? 0;
    if (len <= transcriptionScrollBaselineRef.current) return;
    transcriptionScrollBaselineRef.current = len;
    InteractionManager.runAfterInteractions(() => {
      setTimeout(() => {
        scrollRef.current?.scrollToEnd({ animated: true });
      }, 120);
    });
  }, [visible, transcriptionValue]);

  const handleClose = useCallback(() => {
    wysiwygRef.current?.syncMarkdownToNative();
    Keyboard.dismiss();
    setInlineBanner(null);
    clearBannerTimeout();
    InteractionManager.runAfterInteractions(() => {
      onClose();
    });
  }, [onClose, clearBannerTimeout]);

  const focusWebViewEditor = useCallback(() => {
    wysiwygRef.current?.focusEditor?.(0);
  }, []);

  /** Auto-open keyboard + markdown toolbar when entering the modal */
  useEffect(() => {
    if (!visible) return;

    if (Platform.OS !== 'android') {
      InteractionManager.runAfterInteractions(() => focusWebViewEditor());
      return;
    }

    let cancelled = false;
    let handoffDone = false;
    const tryHandOffToWebView = () => {
      if (cancelled || handoffDone) return;
      handoffDone = true;
      focusWebViewEditor();
    };

    const kbSub = Keyboard.addListener('keyboardDidShow', () => tryHandOffToWebView());

    InteractionManager.runAfterInteractions(() => {
      if (!cancelled) {
        androidImeKickstartRef.current?.focus();
      }
    });

    let rafOuter = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (!cancelled) tryHandOffToWebView();
        });
      });
    });

    return () => {
      cancelled = true;
      kbSub.remove();
      cancelAnimationFrame(rafOuter);
    };
  }, [visible, focusWebViewEditor]);

  const contentPaddingBottom = insets.bottom + 32;

  const transcriptionBlocks = React.useMemo(() => {
    if (!transcriptionValue?.trim()) return [];
    const parts = transcriptionValue.trim().split('\n\n---\n');
    return parts.map((part) => {
      const idx = part.indexOf('\n\n');
      if (idx === -1) return { title: '', content: part.trim() };
      return {
        title: part.slice(0, idx).trim(),
        content: part.slice(idx + 2).trim(),
      };
    });
  }, [transcriptionValue]);

  const handleBlockContentChange = useCallback(
    (blockIndex: number, newContent: string) => {
      const updated = [...transcriptionBlocks];
      if (blockIndex >= updated.length) return;
      updated[blockIndex] = { ...updated[blockIndex], content: newContent };
      const newValue = updated
        .map((b, i) => (i === 0 ? `${b.title}\n\n${b.content}` : `\n\n---\n${b.title}\n\n${b.content}`))
        .join('');
      transcriptionRef.current = newValue;
      onTranscriptionChange?.(newValue);
    },
    [transcriptionBlocks, onTranscriptionChange]
  );

  const hasTranscriptionBlocks = transcriptionBlocks.length > 0;

  const onToolbarBold = useCallback(() => {
    wysiwygRef.current?.exec('bold');
  }, []);

  const onToolbarItalic = useCallback(() => {
    wysiwygRef.current?.exec('italic');
  }, []);

  const onToolbarHeading1 = useCallback(() => {
    wysiwygRef.current?.exec('h1');
  }, []);

  const onToolbarHeading2 = useCallback(() => {
    wysiwygRef.current?.exec('h2');
  }, []);

  const onToolbarToggleBullet = useCallback(() => {
    wysiwygRef.current?.exec('bullet');
  }, []);

  const onToolbarToggleOrdered = useCallback(() => {
    wysiwygRef.current?.exec('ordered');
  }, []);

  const onToolbarToggleTask = useCallback(() => {
    wysiwygRef.current?.exec('task');
  }, []);

  const onToolbarDismissKeyboard = useCallback(() => {
    setKeyboardToolbarDismissed(true);
    wysiwygRef.current?.syncMarkdownToNative();
    wysiwygRef.current?.blur();
    Keyboard.dismiss();
    setNotesBodyFocused(false);
    setWebKeyboardInset(0);
    setRnKeyboardHeight(0);
  }, []);

  const keyboardObstruction = Math.max(webKeyboardInset, rnKeyboardHeight);

  const toolbarProps = {
    onBold: onToolbarBold,
    onItalic: onToolbarItalic,
    onHeading1: onToolbarHeading1,
    onHeading2: onToolbarHeading2,
    onToggleBullet: onToolbarToggleBullet,
    onToggleOrdered: onToolbarToggleOrdered,
    onToggleTask: onToolbarToggleTask,
    onDismissKeyboard: onToolbarDismissKeyboard,
    active: formatState,
  };

  const keyboardVisible = keyboardObstruction > 16;
  const showMarkdownToolbar =
    notesBodyFocused &&
    !keyboardToolbarDismissed &&
    keyboardVisible;
  /** iOS: float above keyboard via RN inset. Android: KAV `height` already lifts layout — anchor bar to bottom of shrunk area. */
  const markdownToolbarBottom =
    Platform.OS === 'ios' ? (keyboardVisible ? keyboardObstruction : 0) : 0;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent={Platform.OS === 'android'}
      onRequestClose={handleClose}
    >
      <StatusBar barStyle="light-content" backgroundColor="#0E0E0F" />
      {Platform.OS === 'android' ? (
        <TextInput
          ref={androidImeKickstartRef}
          style={styles.androidImeKickstart}
          editable
          showSoftInputOnFocus
          caretHidden
          collapsable={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        />
      ) : null}
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
        enabled={
          keyboardVisible ||
          (Platform.OS === 'android' && notesBodyFocused)
        }
      >
        <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
          <View style={styles.titleRow}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={handleClose}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <Ionicons name="chevron-back" size={20} color="rgba(255,255,255,0.85)" />
            </TouchableOpacity>
            <AppText style={styles.title}>{title}</AppText>
          </View>
          {showCameraAction ? (
            <View style={styles.headerActionsRow}>
              <TouchableOpacity
                style={styles.cameraButton}
                onPress={pickCameraOrGallery}
                activeOpacity={0.7}
              >
                {isUploading ? (
                  <ActivityIndicator size="small" color="#0D9488" />
                ) : (
                  <Ionicons name="camera-outline" size={20} color="#0D9488" />
                )}
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        {showCameraAction ? (
          <View>
            {isUploading ? (
              <View
                style={styles.bannerUploading}
                accessibilityRole="summary"
                accessibilityLiveRegion="polite"
                accessibilityLabel="Uploading handwritten note"
              >
                <ActivityIndicator size="small" color="#0D9488" />
                <AppText style={styles.bannerUploadingText}>Uploading handwritten note…</AppText>
              </View>
            ) : null}
            {!isUploading && inlineBanner === 'success' ? (
              <View
                style={styles.bannerSuccess}
                accessibilityRole="summary"
                accessibilityLiveRegion="polite"
              >
                <Ionicons name="checkmark-circle" size={18} color="#34D399" />
                <AppText style={styles.bannerSuccessText}>Transcription added below your notes</AppText>
              </View>
            ) : null}
            {!isUploading && inlineBanner === 'error' ? (
              <View style={[styles.bannerRow, styles.bannerError]} accessibilityRole="alert">
                <Ionicons name="alert-circle-outline" size={18} color="#EF4444" />
                <AppText style={[styles.bannerMutedText, styles.bannerErrorText]}>
                  {bannerErrorMessage || 'Upload failed'}
                </AppText>
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.editorBody}>
          <View style={[styles.wysiwygPane, showCameraAction && styles.wysiwygPaneWithTranscription]}>
            <NotesWysiwygWebEditor
              ref={wysiwygRef}
              mountId={wysiwygSeed.mountId}
              initialMarkdown={wysiwygSeed.markdown}
              placeholder={placeholder}
              onMarkdownChange={onChangeText}
              onFocusChange={handleNotesBodyFocusChange}
              onKeyboardInsetChange={setWebKeyboardInset}
              onFormatStateChange={setFormatState}
            />
          </View>
          {showCameraAction ? (
            <ScrollView
              ref={scrollRef}
              style={styles.transcriptionOuterScroll}
              contentContainerStyle={[
                styles.transcriptionScrollContent,
                { paddingBottom: contentPaddingBottom },
              ]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              nestedScrollEnabled
            >
              {hasTranscriptionBlocks ? (
                <View style={styles.transcriptionSection}>
                  {transcriptionBlocks.map((block, index) => (
                    <View key={index} style={styles.transcriptionBlock}>
                      <View style={styles.transcriptionBlockHeader}>
                        <Ionicons name="scan-outline" size={16} color="rgba(255,255,255,0.45)" />
                        <AppText style={styles.transcriptionBlockTitle}>
                          {formatTranscriptionBlockHeading(block.title)}
                        </AppText>
                      </View>
                      <TextInput
                        value={block.content}
                        onChangeText={(text) => handleBlockContentChange(index, text)}
                        multiline
                        scrollEnabled={false}
                        style={styles.transcriptionBlockInput}
                        textAlignVertical="top"
                        selectionColor="#0D9488"
                        placeholderTextColor="rgba(255,255,255,0.4)"
                        onFocus={() => setNotesBodyFocused(false)}
                      />
                    </View>
                  ))}
                </View>
              ) : (
                <View style={styles.transcriptionHintWrap}>
                  <AppText style={styles.transcriptionHintText}>
                    Photos of your notes will be transcribed and appear here, under what you type.
                  </AppText>
                </View>
              )}
            </ScrollView>
          ) : null}
        </View>

        {showMarkdownToolbar ? (
          <View
            pointerEvents="box-none"
            style={[styles.floatingMarkdownToolbar, { bottom: markdownToolbarBottom }]}
          >
            <MarkdownNotesToolbarBar {...toolbarProps} />
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  androidImeKickstart: {
    position: 'absolute',
    width: 8,
    height: 8,
    opacity: 0.02,
    left: -12,
    top: 0,
    zIndex: 1000,
  },
  container: {
    flex: 1,
    backgroundColor: '#0E0E0F',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  bannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  bannerUploading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  bannerUploadingText: {
    flex: 1,
    fontSize: 14,
    color: 'rgba(255,255,255,0.88)',
    fontWeight: '500',
  },
  bannerSuccess: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(52, 211, 153, 0.12)',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(52, 211, 153, 0.2)',
  },
  bannerSuccessText: {
    flex: 1,
    fontSize: 14,
    color: '#6EE7B7',
    fontWeight: '500',
  },
  bannerMutedText: {
    flex: 1,
    fontSize: 14,
    color: 'rgba(255,255,255,0.75)',
    fontWeight: '500',
  },
  bannerError: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
  },
  bannerErrorText: {
    color: '#F87171',
  },
  floatingMarkdownToolbar: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 100,
    elevation: 12,
  },
  headerActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cameraButton: {
    width: 38,
    height: 38,
    borderRadius: 22,
    backgroundColor: 'rgba(13, 148, 136, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(13, 148, 136, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneButton: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: 'rgba(13, 148, 136, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(13, 148, 136, 0.5)',
  },
  doneButtonText: {
    fontSize: 13,
    color: '#0D9488',
    fontWeight: '600',
  },
  editorBody: {
    flex: 1,
  },
  wysiwygPane: {
    flex: 1,
    minHeight: 200,
  },
  /** ~70% of editor body when OCR/transcription strip is shown (~30% for photos/transcriptions). */
  wysiwygPaneWithTranscription: {
    flex: 7,
  },
  transcriptionOuterScroll: {
    flex: 3,
    minHeight: '25%',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  transcriptionScrollContent: {
    padding: 20,
    flexGrow: 1,
    justifyContent: 'flex-start',
  },
  transcriptionSection: {
    marginTop: 0,
    paddingTop: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255, 255, 255, 0.2)',
  },
  transcriptionHintWrap: {
    marginTop: 0,
    paddingTop: 0,
  },
  transcriptionHintText: {
    fontSize: 14,
    lineHeight: 22,
    color: 'rgba(255,255,255,0.38)',
    fontFamily: 'Outfit-Regular',
    fontStyle: 'italic',
  },
  transcriptionBlock: {
    marginBottom: 20,
    padding: 0,
    backgroundColor: 'transparent',
    borderRadius: 0,
    borderWidth: 0,
  },
  transcriptionBlockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  transcriptionBlockTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#E5E7EB',
    fontFamily: 'Outfit-SemiBold',
  },
  transcriptionBlockInput: {
    fontSize: 16,
    lineHeight: 26,
    color: '#FFFFFF',
    fontFamily: 'Outfit-Regular',
    textAlignVertical: 'top',
    minHeight: 60,
    padding: 0,
  },
});
