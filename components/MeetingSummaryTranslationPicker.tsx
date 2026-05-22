import { AppText } from '@/components/ui/AppText';
import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';

export interface SummaryTranslationMenuOption {
  key: string;
  /** Screen reader / accessibility */
  label: string;
  languageName: string;
  codeLower: string;
  metaLine?: string;
}

export interface MeetingSummaryTranslationPickerProps {
  visible: boolean;
  options: SummaryTranslationMenuOption[];
  selectedKey: string;
  onSelect: (key: string) => void;
  menuTitle: string;
  originalHeading: string;
  originalCodeLower: string;
  originalSubtitle: string;
  /** Desktop parity: hint when viewing canonical while translations exist */
  showAlternateLanguagesDot?: boolean;
}

export function MeetingSummaryTranslationPicker({
  visible,
  options,
  selectedKey,
  onSelect,
  menuTitle,
  originalHeading,
  originalCodeLower,
  originalSubtitle,
  showAlternateLanguagesDot,
}: MeetingSummaryTranslationPickerProps) {
  const { width: windowWidth } = useWindowDimensions();
  const anchorRef = useRef<View>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [anchor, setAnchor] = useState({ x: 0, y: 0, width: 0, height: 0 });

  const openMenu = useCallback(() => {
    anchorRef.current?.measureInWindow((x, y, w, h) => {
      setAnchor({ x, y, width: w, height: h });
      setMenuOpen(true);
    });
  }, []);

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  const pick = useCallback(
    (key: string) => {
      onSelect(key);
      closeMenu();
    },
    [onSelect, closeMenu]
  );

  const menuWidth = Math.min(windowWidth - 24, 320);
  const menuLeft = Math.max(12, Math.min(anchor.x + anchor.width - menuWidth, windowWidth - menuWidth - 12));
  const menuTop = anchor.y + anchor.height + 6;

  if (!visible) {
    return null;
  }

  const originalLabelA11y = `${originalHeading}${originalCodeLower ? ` (${originalCodeLower})` : ''}`;

  return (
    <>
      <View ref={anchorRef} collapsable={false}>
        <TouchableOpacity
          style={styles.iconButton}
          onPress={menuOpen ? closeMenu : openMenu}
          activeOpacity={0.75}
          accessibilityLabel={menuTitle}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="globe-outline" size={20} color="#57d6d2" />
          {showAlternateLanguagesDot ? <View style={styles.newDot} /> : null}
        </TouchableOpacity>
      </View>

      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={closeMenu}>
        <View style={styles.modalRoot}>
          <Pressable style={styles.backdrop} onPress={closeMenu} />
          <View
            style={[
              styles.menuCard,
              {
                top: menuTop,
                left: menuLeft,
                width: menuWidth,
              },
            ]}
          >
            <View style={styles.menuHeaderRow}>
              <AppText style={styles.menuTitle} numberOfLines={2}>
                {menuTitle}
              </AppText>
              <TouchableOpacity onPress={closeMenu} hitSlop={12}>
                <Ionicons name="close" size={22} color="#9CA7B3" />
              </TouchableOpacity>
            </View>
            <ScrollView
              style={styles.menuScroll}
              keyboardShouldPersistTaps="handled"
              nestedScrollEnabled
              showsVerticalScrollIndicator={false}
            >
              <TouchableOpacity
                style={[styles.menuRow, styles.menuRowOriginal, selectedKey === 'canonical' && styles.menuRowActive]}
                onPress={() => pick('canonical')}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={originalLabelA11y}
                accessibilityHint={originalSubtitle}
              >
                <View style={styles.menuRowBody}>
                  <AppText style={styles.originalTitleRow}>
                    <AppText style={styles.originalTitle}>{originalHeading}</AppText>
                    {originalCodeLower ? (
                      <AppText style={styles.originalCode}>{` (${originalCodeLower})`}</AppText>
                    ) : null}
                  </AppText>
                  <AppText style={styles.originalSubtitle} numberOfLines={3}>
                    {originalSubtitle}
                  </AppText>
                </View>
                {selectedKey === 'canonical' ? (
                  <Ionicons name="checkmark-circle" size={20} color="#0D9488" />
                ) : null}
              </TouchableOpacity>

              <View style={styles.menuDivider} />

              {options.map((row) => {
                const selected = selectedKey === row.key;
                return (
                  <TouchableOpacity
                    key={row.key}
                    style={[styles.menuRow, selected && styles.menuRowActive]}
                    onPress={() => pick(row.key)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel={row.label}
                    accessibilityHint={row.metaLine}
                  >
                    <View style={styles.menuRowBody}>
                      <AppText style={styles.translationTitleRow}>
                        <AppText style={[styles.translationLang, selected && styles.translationLangSelected]}>
                          {row.languageName}
                        </AppText>
                        <AppText style={styles.translationCodeParen}>{` (${row.codeLower})`}</AppText>
                      </AppText>
                      {row.metaLine ? (
                        <AppText style={styles.translationMeta} numberOfLines={2}>
                          {row.metaLine}
                        </AppText>
                      ) : null}
                    </View>
                    {selected ? <Ionicons name="checkmark-circle" size={20} color="#0D9488" /> : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  iconButton: {
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(87, 214, 210, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(87, 214, 210, 0.28)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  newDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#F97316',
    borderWidth: 1,
    borderColor: '#1C1C1C',
  },
  modalRoot: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  menuCard: {
    position: 'absolute',
    zIndex: 2,
    maxHeight: 420,
    backgroundColor: '#252525',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 12,
  },
  menuHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  menuTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#F3F4F6',
  },
  menuScroll: {
    maxHeight: 340,
  },
  menuDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.08)',
    marginHorizontal: 14,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 14,
    gap: 10,
  },
  menuRowOriginal: {
    paddingBottom: 12,
  },
  menuRowActive: {
    backgroundColor: 'rgba(13, 148, 136, 0.14)',
  },
  menuRowBody: {
    flex: 1,
  },
  originalTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
  },
  originalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  originalCode: {
    fontSize: 16,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  originalSubtitle: {
    marginTop: 6,
    fontSize: 13,
    fontWeight: '400',
    color: '#9CA3AF',
    lineHeight: 18,
  },
  translationTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
  },
  translationLang: {
    fontSize: 15,
    fontWeight: '600',
    color: '#E5E7EB',
  },
  translationLangSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  translationCodeParen: {
    fontSize: 15,
    fontWeight: '500',
    color: '#9CA3AF',
  },
  translationMeta: {
    marginTop: 5,
    fontSize: 12,
    fontWeight: '400',
    color: '#9CA3AF',
  },
});
