/**
 * EnhanceNotesPromptSheet — Bottom sheet expandible para elegir el formato de notas.
 * Snap más bajos: altura inicial compacta y máximo moderado (pocas opciones de formato).
 */

import {
  summaryPromptsApi,
  type SummaryPrompt,
  type SummaryPromptCategory,
} from '@/api/summaryPromptsApi';
import { AppText } from '@/components/ui/AppText';
import { useTranslation } from '@/hooks/useTranslation';
import { getTranslatedSummaryPromptDisplayName } from '@/utils/getTranslatedSummaryPromptDisplayName';
import { Ionicons } from '@expo/vector-icons';
import type { BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import * as Lucide from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const ACCENT_GREEN = '#0D9488';
const TEXT_SECONDARY = '#9CA3AF';

function toPascalCase(str: string): string {
  return str.split('-').map(s => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()).join('');
}

export interface EnhanceNotesPromptSheetProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: (prompt: SummaryPrompt) => void;
  confirmLabel?: string;
  title?: string;
  /**
   * `gorhom`: BottomSheetModal (portal) — Past Meetings.
   * `overlay`: capa absoluta dentro del mismo Modal del summary (segundo RN Modal no es fiable encima de fullscreen).
   */
  presentation?: 'gorhom' | 'overlay';
  /** Only prompts in this category (default `enhanced_notes` — the four Enhance templates). */
  promptCategoryFilter?: SummaryPromptCategory;
}

export function EnhanceNotesPromptSheet({
  visible,
  onClose,
  onConfirm,
  confirmLabel = 'Continue',
  title = 'What type of note?',
  presentation = 'gorhom',
  promptCategoryFilter = 'enhanced_notes',
}: EnhanceNotesPromptSheetProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const bottomSheetModalRef = useRef<BottomSheetModal>(null);
  const [prompts, setPrompts] = useState<SummaryPrompt[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPrompt, setSelectedPrompt] = useState<SummaryPrompt | null>(null);
  /** Remount BottomSheet on each open so layout (footer below list) stays correct in meeting-summary overlay. */
  const [overlayLayoutKey, setOverlayLayoutKey] = useState(0);

  const snapPoints = useMemo(() => ['55%', '90%'], []);

  const renderSheetBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        disappearsOnIndex={-1}
        appearsOnIndex={0}
        opacity={0.5}
        pressBehavior="close"
      />
    ),
    []
  );

  const handleOverlaySheetChange = useCallback(
    (index: number) => {
      if (index === -1) {
        onClose();
      }
    },
    [onClose]
  );

  useEffect(() => {
    if (!visible) {
      if (presentation === 'gorhom') {
        bottomSheetModalRef.current?.dismiss();
      }
      return;
    }
    if (presentation === 'overlay') {
      setOverlayLayoutKey((k) => k + 1);
    }
    setLoading(true);
    setSelectedPrompt(null);
    summaryPromptsApi
      .list()
      .then((list) => {
        setPrompts(list.filter((p) => p.promptCategory === promptCategoryFilter));
        setLoading(false);
      })
      .catch(() => {
        setPrompts([]);
        setLoading(false);
      });

    if (presentation === 'overlay') {
      return;
    }

    bottomSheetModalRef.current?.present();
  }, [visible, presentation, promptCategoryFilter]);

  const handleDismiss = useCallback(() => {
    onClose();
  }, [onClose]);

  const handleConfirm = useCallback(() => {
    if (selectedPrompt) {
      onConfirm(selectedPrompt);
      if (presentation === 'gorhom') {
        bottomSheetModalRef.current?.dismiss();
      }
      onClose();
    }
  }, [selectedPrompt, onConfirm, onClose, presentation]);

  const handleClosePress = useCallback(() => {
    if (presentation === 'gorhom') {
      bottomSheetModalRef.current?.dismiss();
    }
    onClose();
  }, [onClose, presentation]);

  /** Modal/summary overlay often reports bottom inset 0 — reserve space above home indicator */
  const safeBottom = Math.max(insets.bottom, 34);
  const contentPaddingBottom = safeBottom + 20;

  const listScrollBlock = (
    <>
      {loading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={ACCENT_GREEN} />
          <AppText style={styles.loadingText}>{t('notesView.loadingFormats')}</AppText>
        </View>
      ) : prompts.length === 0 ? (
        <AppText style={styles.emptyText}>{t('notesView.noFormatsAvailable')}</AppText>
      ) : (
        <View style={styles.promptList}>
          {prompts.map((p) => {
            const iconName = toPascalCase(p.icon || 'file-text');
            const IconComp =
              (Lucide as unknown as Record<string, React.ComponentType<{ size?: number; color?: string }>>)[iconName] ??
              Lucide.FileText;
            const isSelected = selectedPrompt?._id === p._id;
            return (
              <TouchableOpacity
                key={p._id}
                style={[styles.promptRow, isSelected && styles.promptRowSelected]}
                onPress={() => setSelectedPrompt(p)}
                activeOpacity={0.7}
              >
                <IconComp size={20} color={isSelected ? ACCENT_GREEN : TEXT_SECONDARY} />
                <AppText style={[styles.promptName, isSelected && styles.promptNameSelected]}>
                  {getTranslatedSummaryPromptDisplayName({ _id: p._id, name: p.name }, t)}
                </AppText>
                {isSelected ? <Ionicons name="checkmark-circle" size={22} color={'#D2D2D2'} /> : null}
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </>
  );

  const confirmFooter =
    !loading && prompts.length > 0 ? (
      <TouchableOpacity
        style={[
          styles.confirmButton,
          presentation === 'overlay' && styles.confirmButtonOverlay,
          !selectedPrompt && styles.confirmButtonDisabled,
        ]}
        onPress={handleConfirm}
        disabled={!selectedPrompt}
        activeOpacity={0.8}
      >
        <AppText style={[styles.confirmButtonText, !selectedPrompt && styles.confirmButtonTextDisabled]}>
          {confirmLabel}
        </AppText>
      </TouchableOpacity>
    ) : null;

  const headerRow = (
    <View style={styles.header}>
      <AppText style={styles.title}>{title}</AppText>
      <TouchableOpacity onPress={handleClosePress} style={styles.closeButton}>
        <Ionicons name="close" size={28} color="#fff" />
      </TouchableOpacity>
    </View>
  );

  /** Past Meetings (`gorhom`) — sin cambios de layout. */
  const sheetBody = (
    <View style={[styles.content, { paddingTop: 24, paddingBottom: contentPaddingBottom }]}>
      {headerRow}
      <BottomSheetScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContentInner}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {listScrollBlock}
      </BottomSheetScrollView>
      {confirmFooter}
    </View>
  );

  /**
   * Meeting summary fullscreen Modal: layout propio. Sin flexGrow en el scroll (evita que el scroll se coma
   * el alto y recorte el Continue en la 2.ª apertura). Pie con flexShrink: 0 siempre debajo de la lista.
   */
  const overlaySheetBody = (
    <View style={styles.overlaySheetInner}>
      <View style={styles.overlayHeader}>{headerRow}</View>
      <BottomSheetScrollView
        style={styles.overlayScroll}
        contentContainerStyle={styles.overlayScrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {listScrollBlock}
      </BottomSheetScrollView>
      {confirmFooter ? (
        <View style={[styles.overlayFooter, { paddingBottom: safeBottom }]}>{confirmFooter}</View>
      ) : null}
    </View>
  );

  if (presentation === 'overlay') {
    if (!visible) {
      return null;
    }
    return (
      <View style={styles.overlayLayer} pointerEvents="box-none">
        <BottomSheet
          key={overlayLayoutKey}
          index={0}
          snapPoints={snapPoints}
          enableDynamicSizing={false}
          enablePanDownToClose
          onChange={handleOverlaySheetChange}
          backdropComponent={renderSheetBackdrop}
          backgroundStyle={styles.sheetBackground}
          handleIndicatorStyle={styles.handleIndicator}
          bottomInset={Math.max(insets.bottom, 12) + 8}
          animateOnMount
        >
          {overlaySheetBody}
        </BottomSheet>
      </View>
    );
  }

  return (
    <BottomSheetModal
      ref={bottomSheetModalRef}
      snapPoints={snapPoints}
      enableDynamicSizing={false}
      enablePanDownToClose
      onDismiss={handleDismiss}
      bottomInset={Math.max(insets.bottom, 12) + 8}
      handleIndicatorStyle={styles.handleIndicator}
      backgroundStyle={styles.sheetBackground}
      backdropComponent={renderSheetBackdrop}
    >
      {sheetBody}
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  overlayLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 200000,
    elevation: 200000,
  },
  overlaySheetInner: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 24,
  },
  overlayHeader: {
    flexShrink: 0,
  },
  overlayScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  overlayScrollContent: {
    paddingBottom: 0,
  },
  overlayFooter: {
    flexShrink: 0,
    paddingTop: 8,
  },
  sheetBackground: {
    backgroundColor: '#1C1C1C',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  handleIndicator: {
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
  },
  content: {
    paddingHorizontal: 24,
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 0,
    paddingBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#ffffff',
    lineHeight: 28,
  },
  closeButton: {
    padding: 4,
  },
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  scrollContentInner: {
    flexGrow: 0,
    paddingBottom: 0,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 24,
  },
  loadingText: {
    fontSize: 14,
    color: '#D2D2D2',
  },
  emptyText: {
    fontSize: 14,
    color: '#D2D2D2',
    paddingVertical: 24,
  },
  promptList: {
    gap: 8,
  },
  promptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  promptRowSelected: {
    backgroundColor: 'rgba(13, 148, 136, 0.15)',
    borderColor: 'rgba(13, 148, 136, 0.4)',
  },
  promptName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: '#D2D2D2',
  },
  promptNameSelected: {
    color: '#D2D2D2',
  },
  confirmButton: {
    marginTop: 16,
    backgroundColor: ACCENT_GREEN,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  confirmButtonOverlay: {
    marginTop: 0,
  },
  confirmButtonDisabled: {
    backgroundColor: '#374151',
    opacity: 0.6,
  },
  confirmButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    fontFamily: 'Outfit-SemiBold',
  },
  confirmButtonTextDisabled: {
    color: TEXT_SECONDARY,
  },
});
