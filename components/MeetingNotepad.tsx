/**
 * MeetingNotepad — bottom sheet notepad during an active recording session.
 *
 * Editing strategy:
 * - The bottom sheet shows a tappable notes preview.
 * - Tapping the notes area opens a full-screen Modal editor that is completely
 *   independent of the bottom sheet. This bypasses all bottom-sheet/keyboard
 *   fighting that causes glitching.
 * - Inside the Modal, KeyboardAvoidingView + WebView markdown preview + ScrollView + TextInput
 *   give a stable editing experience with formatted preview above the markdown source.
 * - Max expansion is capped below the device safe top (notch / Dynamic Island)
 *   via topInset + maxDynamicContentSize so long notes scroll instead of covering the header.
 */

import {
  MeetingLiveAskAIHeaderButton,
  MeetingLiveAskAIProvider,
} from '@/components/MeetingLiveAskAI';
import { MeetingNotesMarkdown } from '@/components/MeetingNotesMarkdown';
import { NotesMarkdownWebPreview } from '@/components/NotesMarkdownWebPreview';
import { NotesEditorModal } from '@/components/NotesEditorModal';
import { TranscriptionReadOnlyBlocks } from '@/components/TranscriptionReadOnlyBlocks';
import { AppText } from '@/components/ui/AppText';
import { useHandwrittenNotesUpload } from '@/hooks/useHandwrittenNotesUpload';
import { useTranslation } from '@/hooks/useTranslation';
import { Ionicons } from '@expo/vector-icons';
import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Keyboard,
  Platform,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';


/**
 * Space reserved above the bottom of the screen for the live-session dock in
 * `app/(tabs)/index.tsx` (`bottomDock`): waveform row + transport controls + dock padding.
 * Keep this aligned with the current compact dock so the minimized Notes chip
 * sits just above the controls instead of floating into transcript content.
 */
export const BOTTOM_BAR_HEIGHT = Platform.OS === 'ios' ? 120 : 136;

/** Extra px below safe-area top so the sheet header stays clear of status bar / camera housing */
const NOTES_SHEET_TOP_BUFFER = 12;

export interface MeetingNotepadProps {
  value: string;
  onChangeText: (text: string) => void;
  bottomInset?: number;
  meetingId?: string | null;
  /** During-meeting: images and transcription from handwritten notes */
  meetingNotesImages?: string[];
  onImageUrlSuccess?: (url: string) => void;
  /** When upload+OCR succeeds; backend persists in meetingNotesImageTranscripts when meetingId is set */
  onImageTranscriptEntry?: (entry: {
    imageUrl: string;
    transcribedText: string;
    shortDescription?: string;
  }) => void;
  transcriptionValue?: string;
  onTranscriptionChange?: (text: string) => void;
  /** Live session: Ask AI chip + sheet (same backend rules as desktop). Omit to leave notepad unchanged. */
  liveAskAI?: {
    meetingId: string | null | undefined;
    sessionActive: boolean;
    hasTranscript?: boolean;
  };
  /** When true, show a locked bar instead of notes (premium feature). */
  premiumLocked?: boolean;
  onPremiumLockedPress?: () => void;
}

export function MeetingNotepad({
  value,
  onChangeText,
  bottomInset = BOTTOM_BAR_HEIGHT,
  meetingId,
  meetingNotesImages,
  onImageUrlSuccess,
  onImageTranscriptEntry,
  transcriptionValue = '',
  onTranscriptionChange,
  liveAskAI,
  premiumLocked = false,
  onPremiumLockedPress,
}: MeetingNotepadProps) {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const bottomSheetRef = useRef<BottomSheet>(null);
  const [snapIndex, setSnapIndex] = useState(1);
  const [showEditor, setShowEditor] = useState(false);
  const transcriptionRef = useRef(transcriptionValue);

  useEffect(() => {
    transcriptionRef.current = transcriptionValue;
  }, [transcriptionValue]);

  const { snapPoints, maxDynamicContentSize } = useMemo(() => {
    const { height: windowH } = Dimensions.get('window');
    const minimizedHeight = Math.max(28, Math.round(windowH * 0.08) - 16);
    const safeTop = insets.top + NOTES_SHEET_TOP_BUFFER;
    const bottomReserve = bottomInset + insets.bottom;
    // With enableDynamicSizing, long content can add a detent; cap measured content so expansion
    // never exceeds the usable band (matches inset container height once topInset is set).
    const maxDynamicContentSize = Math.max(
      280,
      windowH - safeTop - bottomReserve
    );
    return {
      snapPoints: [minimizedHeight, '45%', '90%'],
      maxDynamicContentSize,
    };
  }, [insets.top, insets.bottom, bottomInset]);

  const handleSheetChanges = useCallback((index: number) => {
    setSnapIndex(index);
  }, []);

  const closeNotes = useCallback(() => {
    bottomSheetRef.current?.snapToIndex(0);
  }, []);

  const openNotes = useCallback(() => {
    bottomSheetRef.current?.snapToIndex(1);
  }, []);

  const openEditorToNotes = useCallback(() => {
    setShowEditor(true);
  }, []);

  const closeEditor = useCallback(() => {
    Keyboard.dismiss();
    setShowEditor(false);
    bottomSheetRef.current?.snapToIndex(1);
  }, []);

  const handleUploadSuccess = useCallback(
    (result: {
      url: string;
      transcribedText?: string;
      shortDescription?: string;
      noReadableText?: boolean;
    }) => {
      onImageUrlSuccess?.(result.url);
      if (!result.noReadableText && result.transcribedText?.trim()) {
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
      }
    },
    [onImageUrlSuccess, onImageTranscriptEntry, onTranscriptionChange]
  );

  const { pickCameraOrGallery, isUploading } = useHandwrittenNotesUpload({
    meetingId,
    onSuccess: handleUploadSuccess,
  });

  const renderHandle = useCallback(
    () => (
      <View style={[
        styles.handleContainer,
        snapIndex === 0 && styles.handleContainerMinimized,
        snapIndex === 0 && styles.handleContainerMinimizedWrapper,
      ]}>
        {snapIndex === 0 ? (
          <>
            {/* Botón principal: siempre centrado, posición fija */}
            <TouchableOpacity
              style={[styles.openNotesButton, styles.openNotesButtonMinimized]}
              onPress={openNotes}
              activeOpacity={0.7}
            >
              <Ionicons name="document-text-outline" size={16} color="rgba(255,255,255,0.7)" />
              <AppText style={styles.openNotesButtonText}>
                {t('meeting.notes')}
              </AppText>
              <Ionicons name="chevron-up" size={14} color="rgba(255,255,255,0.6)" />
            </TouchableOpacity>
          </>
        ) : (
          <View style={styles.dragHandle} />
        )}
      </View>
    ),
    [snapIndex, openNotes]
  );

  const showSheetHeader = snapIndex > 0;

  if (premiumLocked) {
    return (
      <View
        style={[styles.lockedOuter, { paddingBottom: bottomInset + insets.bottom }]}
        pointerEvents="box-none"
      >
        <TouchableOpacity
          style={styles.lockedBar}
          onPress={onPremiumLockedPress}
          activeOpacity={0.85}
        >
          <Ionicons name="ribbon" size={20} color="#fbbf24" />
          <View style={styles.lockedBarTextCol}>
            <AppText style={styles.lockedBarTitle}>{t('premium.premiumLockedMeetingNotes')}</AppText>
            <AppText style={styles.lockedBarSubtitle}>{t('premium.premiumLockedTapToUpgrade')}</AppText>
          </View>
          <Ionicons name="chevron-up" size={18} color="rgba(255,255,255,0.5)" />
        </TouchableOpacity>
      </View>
    );
  }

  const notepadBody = (
    <>
      {/* ── Bottom Sheet (preview / launcher) ───────────────────────── */}
      <BottomSheet
        ref={bottomSheetRef}
        index={1}
        snapPoints={snapPoints}
        onChange={handleSheetChanges}
        enablePanDownToClose={false}
        handleComponent={renderHandle}
        backgroundStyle={styles.sheetBackground}
        topInset={insets.top + NOTES_SHEET_TOP_BUFFER}
        bottomInset={bottomInset + insets.bottom}
        maxDynamicContentSize={maxDynamicContentSize}
        keyboardBehavior="interactive"
        keyboardBlurBehavior="restore"
        android_keyboardInputMode="adjustResize"
      >
        {showSheetHeader ? (
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <AppText style={styles.title}>{t('meeting.meetingNotes')}</AppText>
              <View style={styles.titleActions}>
                {liveAskAI ? (
                  <MeetingLiveAskAIHeaderButton visible />
                ) : null}
                <TouchableOpacity
                  style={styles.cameraButton}
                  onPress={pickCameraOrGallery}
                  activeOpacity={0.7}
                >
                  {isUploading ? (
                    <ActivityIndicator size="small" color="#0D9488" />
                  ) : (
                    <Ionicons name="camera-outline" size={18} color="#0D9488" />
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.closeNotesButton}
                  onPress={closeNotes}
                  activeOpacity={0.7}
                >
                  <Ionicons name="chevron-down" size={16} color="rgba(255,255,255,0.6)" />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ) : null}

        {/* Read-only preview: user notes (tap → editor) + OCR transcription in one scroll */}
        <BottomSheetScrollView
          contentContainerStyle={[
            styles.previewContent,
            { paddingBottom: insets.bottom + 24 },
            !showSheetHeader && styles.previewContentCollapsed,
          ]}
          showsVerticalScrollIndicator
          keyboardShouldPersistTaps="handled"
        >
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={openEditorToNotes}
            style={styles.previewUserNotesTouchable}
          >
            <View
              style={snapIndex === 0 ? styles.previewMarkdownCollapsed : styles.previewMarkdownExpanded}
            >
              {snapIndex === 0 ? (
                <MeetingNotesMarkdown
                  markdown={value}
                  placeholder={t('meeting.tapToWriteNotes')}
                  placeholderStyle={[styles.previewText, styles.previewPlaceholder]}
                  tone="notepad"
                />
              ) : (
                <NotesMarkdownWebPreview
                  markdown={value}
                  placeholder={t('meeting.tapToWriteNotes')}
                />
              )}
            </View>
          </TouchableOpacity>
          {transcriptionValue.trim() ? (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={openEditorToNotes}
              style={styles.previewTranscriptionSection}
            >
              <TranscriptionReadOnlyBlocks transcriptionText={transcriptionValue} />
            </TouchableOpacity>
          ) : null}
        </BottomSheetScrollView>
      </BottomSheet>

      {/* ── Full-Screen Editor Modal ────────────────────────────────── */}
      <NotesEditorModal
        visible={showEditor}
        value={value}
        onChangeText={onChangeText}
        onClose={closeEditor}
        showCameraAction
        meetingId={meetingId ?? undefined}
        transcriptionValue={transcriptionValue}
        onTranscriptionChange={onTranscriptionChange}
        onImageUrlSuccess={onImageUrlSuccess}
        onImageTranscriptEntry={onImageTranscriptEntry}
      />
    </>
  );

  if (liveAskAI) {
    return (
      <MeetingLiveAskAIProvider
        meetingId={liveAskAI.meetingId}
        sessionActive={liveAskAI.sessionActive}
        bottomInset={bottomInset + insets.bottom}
        hasTranscript={liveAskAI.hasTranscript}
      >
        {notepadBody}
      </MeetingLiveAskAIProvider>
    );
  }

  return notepadBody;
}

const styles = StyleSheet.create({
  lockedOuter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 40,
    paddingHorizontal: 16,
  },
  lockedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#1C1C1C',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  lockedBarTextCol: {
    flex: 1,
    minWidth: 0,
  },
  lockedBarTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  lockedBarSubtitle: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 13,
    marginTop: 2,
  },
  sheetBackground: {
    backgroundColor: '#0E0E0F',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  handleContainer: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  handleContainerMinimized: {
    paddingTop: 7,
    paddingBottom: 1,
  },
  handleContainerMinimizedWrapper: {
    width: '100%',
    position: 'relative',
  },
  handleContainerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: 16,
  },
  handleActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  openNotesButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  openNotesButtonMinimized: {
    marginTop: 3,
    paddingBottom: 5,
  },
  openNotesButtonText: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.7)',
    fontWeight: '500',
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    paddingBottom: 12,
  },
  titleActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  cameraButton: {
    padding: 6,
    borderRadius: 16,
    backgroundColor: 'rgba(13, 148, 136, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(13, 148, 136, 0.4)',
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 16,
    backgroundColor: 'rgba(13, 148, 136, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(13, 148, 136, 0.4)',
  },
  editButtonText: {
    fontSize: 13,
    color: '#0D9488',
    fontWeight: '600',
  },
  closeNotesButton: {
    padding: 6,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  previewContent: {
    paddingHorizontal: 20,
    paddingTop: 4,
    flexGrow: 1,
  },
  previewContentCollapsed: {
    paddingTop: 8,
    flexGrow: 1,
  },
  previewUserNotesTouchable: {
    minHeight: 72,
    flexGrow: 1,
  },
  previewMarkdownExpanded: {
    minHeight: 72,
    flex: 1,
  },
  /** Minimized sheet: clip rendered markdown to the visible band (same renderer as expanded). */
  previewMarkdownCollapsed: {
    maxHeight: 112,
    overflow: 'hidden',
  },
  previewTranscriptionSection: {
    marginTop: 20,
    paddingTop: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  previewText: {
    fontSize: 15,
    lineHeight: 22,
    color: 'rgba(255,255,255,0.85)',
  },
  previewPlaceholder: {
    color: 'rgba(255,255,255,0.35)',
    fontStyle: 'italic',
  },

});
