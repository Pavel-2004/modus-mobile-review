import type { FormattedPromptNoteEntry } from '@/api/meetingApi';
import { AppText } from '@/components/ui/AppText';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    TouchableOpacity,
    View,
    useWindowDimensions,
} from 'react-native';

const SEEN_PREFIX = 'modusNotesSourceSeen:';

export type ModusNotesSourceSelection =
  | { kind: 'summary' }
  | { kind: 'prompt'; promptId: string; versionIndex: number };

export interface ModusNotesSourcePickerProps {
  meetingScopeId: string;
  formattedAINotes?: string | null;
  formattedPromptNotesHistory?: FormattedPromptNoteEntry[] | null;
  promptTitleById: Record<string, string>;
  selection: ModusNotesSourceSelection;
  onChangeSelection: (next: ModusNotesSourceSelection) => void;
  /** Show picker when more than one “source” or any prompt has multiple versions */
  visible: boolean;
}

function historySignature(history: FormattedPromptNoteEntry[]): string {
  if (!history.length) return '';
  return [...history]
    .map((e) => `${e.summaryPromptId}:${e.createdAt}`)
    .sort()
    .join('|');
}

function formatVersionLine(entry: FormattedPromptNoteEntry, indexFromNewest: number, total: number): string {
  if (total <= 1) return '';
  if (indexFromNewest === 0) return 'Latest';
  const d = new Date(entry.createdAt);
  if (Number.isNaN(d.getTime())) return `Version ${total - indexFromNewest}`;
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function ModusNotesSourcePicker({
  meetingScopeId,
  formattedAINotes,
  formattedPromptNotesHistory,
  promptTitleById,
  selection,
  onChangeSelection,
  visible,
}: ModusNotesSourcePickerProps) {
  const { width: windowWidth } = useWindowDimensions();
  const anchorRef = useRef<View>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [anchor, setAnchor] = useState({ x: 0, y: 0, width: 0, height: 0 });
  const [expandedPromptId, setExpandedPromptId] = useState<string | null>(null);
  const [lastSeenSig, setLastSeenSig] = useState<string | null>(null);

  const history = formattedPromptNotesHistory ?? [];

  const groups = useMemo(() => {
    const m = new Map<string, FormattedPromptNoteEntry[]>();
    for (const e of history) {
      const arr = m.get(e.summaryPromptId) ?? [];
      arr.push(e);
      m.set(e.summaryPromptId, arr);
    }
    for (const arr of m.values()) {
      arr.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    return m;
  }, [history]);

  const promptOrder = useMemo(() => {
    const seen = new Set<string>();
    const order: string[] = [];
    for (const e of history) {
      if (seen.has(e.summaryPromptId)) continue;
      seen.add(e.summaryPromptId);
      order.push(e.summaryPromptId);
    }
    return order;
  }, [history]);

  const sig = useMemo(() => historySignature(history), [history]);

  useEffect(() => {
    if (!menuOpen) return;
    if (selection.kind !== 'prompt') return;
    const versions = groups.get(selection.promptId);
    if (versions && versions.length > 1) {
      setExpandedPromptId(selection.promptId);
    }
  }, [menuOpen, selection, groups]);

  useEffect(() => {
    if (!meetingScopeId) {
      setLastSeenSig('');
      return;
    }
    let cancelled = false;
    AsyncStorage.getItem(`${SEEN_PREFIX}${meetingScopeId}`)
      .then((v) => {
        if (!cancelled) setLastSeenSig(v ?? '');
      })
      .catch(() => {
        if (!cancelled) setLastSeenSig('');
      });
    return () => {
      cancelled = true;
    };
  }, [meetingScopeId]);

  const showNewDot = Boolean(
    meetingScopeId &&
      sig &&
      lastSeenSig !== null &&
      sig !== lastSeenSig
  );

  const openMenu = useCallback(() => {
    anchorRef.current?.measureInWindow((x, y, w, h) => {
      setAnchor({ x, y, width: w, height: h });
      setMenuOpen(true);
      void persistSeen();
    });
  }, [persistSeen]);

  const persistSeen = useCallback(async () => {
    if (!meetingScopeId || !sig) return;
    setLastSeenSig(sig);
    try {
      await AsyncStorage.setItem(`${SEEN_PREFIX}${meetingScopeId}`, sig);
    } catch {
      /* ignore */
    }
  }, [meetingScopeId, sig]);

  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    setExpandedPromptId(null);
  }, []);

  const selectSummary = useCallback(() => {
    onChangeSelection({ kind: 'summary' });
    closeMenu();
  }, [onChangeSelection, closeMenu]);

  const selectPromptVersion = useCallback(
    (promptId: string, versionIndex: number) => {
      onChangeSelection({ kind: 'prompt', promptId, versionIndex });
      closeMenu();
    },
    [onChangeSelection, closeMenu]
  );

  const toggleNested = useCallback((promptId: string) => {
    setExpandedPromptId((prev) => (prev === promptId ? null : promptId));
  }, []);

  const menuWidth = Math.min(windowWidth - 24, 320);
  const menuLeft = Math.max(12, Math.min(anchor.x + anchor.width - menuWidth, windowWidth - menuWidth - 12));
  const menuTop = anchor.y + anchor.height + 6;

  const isSummarySelected = selection.kind === 'summary';

  if (!visible) {
    return null;
  }

  return (
    <>
      <View ref={anchorRef} collapsable={false}>
        <TouchableOpacity
          style={styles.iconButton}
          onPress={menuOpen ? closeMenu : openMenu}
          activeOpacity={0.75}
          accessibilityLabel="Choose note version"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="layers-outline" size={20} color="#0D9488" />
          {showNewDot ? <View style={styles.newDot} /> : null}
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
            <AppText style={styles.menuTitle}>Note versions</AppText>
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
            {formattedAINotes?.trim() ? (
              <TouchableOpacity
                style={[styles.menuRow, isSummarySelected && styles.menuRowActive]}
                onPress={selectSummary}
                activeOpacity={0.7}
              >
                <View style={styles.menuRowMain}>
                  <Ionicons name="document-text-outline" size={18} color={isSummarySelected ? '#ffffff' : '#9CA7B3'} />
                  <AppText style={[styles.menuRowLabel, isSummarySelected && styles.menuRowLabelActive]} numberOfLines={2}>
                    Summary
                  </AppText>
                </View>
                {isSummarySelected ? <Ionicons name="checkmark-circle" size={20} color="#0D9488" /> : null}
              </TouchableOpacity>
            ) : null}

            {promptOrder.map((promptId) => {
              const versions = groups.get(promptId) ?? [];
              const label =
                (promptTitleById[promptId] && promptTitleById[promptId].trim()) || 'Enhanced note';
              const multi = versions.length > 1;
              const isPromptKind = selection.kind === 'prompt' && selection.promptId === promptId;
              const expanded = expandedPromptId === promptId;

              if (!multi) {
                const selectedHere = isPromptKind && selection.versionIndex === 0;
                return (
                  <TouchableOpacity
                    key={promptId}
                    style={[styles.menuRow, selectedHere && styles.menuRowActive]}
                    onPress={() => selectPromptVersion(promptId, 0)}
                    activeOpacity={0.7}
                  >
                    <View style={styles.menuRowMain}>
                      <Ionicons name="sparkles-outline" size={18} color={selectedHere ? '#ffffff' : '#9CA7B3'} />
                      <AppText style={[styles.menuRowLabel, selectedHere && styles.menuRowLabelActive]} numberOfLines={2}>
                        {label}
                      </AppText>
                    </View>
                    {selectedHere ? <Ionicons name="checkmark-circle" size={20} color="#0D9488" /> : null}
                  </TouchableOpacity>
                );
              }

              return (
                <View key={promptId} style={styles.nestedBlock}>
                  <TouchableOpacity
                    style={[styles.menuRow, styles.menuRowNestedHeader, expanded && styles.menuRowNestedHeaderOpen]}
                    onPress={() => toggleNested(promptId)}
                    activeOpacity={0.7}
                  >
                    <View style={styles.menuRowMain}>
                      <Ionicons name="sparkles-outline" size={18} color="#9CA7B3" />
                      <View style={styles.nestedHeaderText}>
                        <AppText style={styles.menuRowLabel} numberOfLines={2}>
                          {label}
                        </AppText>
                        <AppText style={styles.nestedMeta}>{versions.length} versions · newest first</AppText>
                      </View>
                    </View>
                    <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color="#9CA7B3" />
                  </TouchableOpacity>
                  {expanded ? (
                    <View style={styles.nestedList}>
                      {versions.map((entry, idx) => {
                        const selectedHere = isPromptKind && selection.versionIndex === idx;
                        const line = formatVersionLine(entry, idx, versions.length);
                        return (
                          <TouchableOpacity
                            key={`${entry.createdAt}-${idx}`}
                            style={[styles.nestedRow, selectedHere && styles.nestedRowActive]}
                            onPress={() => selectPromptVersion(promptId, idx)}
                            activeOpacity={0.7}
                          >
                            <View style={styles.nestedRowBullet} />
                            <AppText
                              style={[styles.nestedRowLabel, selectedHere && styles.nestedRowLabelActive]}
                              numberOfLines={2}
                            >
                              {line}
                            </AppText>
                            {selectedHere ? (
                              <Ionicons name="checkmark-circle" size={18} color="#0D9488" style={styles.nestedCheck} />
                            ) : null}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  ) : null}
                </View>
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
    backgroundColor: 'rgba(13, 148, 136, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(13, 148, 136, 0.28)',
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
    maxHeight: 380,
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
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  menuTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#F3F4F6',
  },
  menuScroll: {
    maxHeight: 300,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 10,
  },
  menuRowActive: {
    backgroundColor: 'rgba(13, 148, 136, 0.14)',
  },
  menuRowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  menuRowLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: '#E5E7EB',
  },
  menuRowLabelActive: {
    color: '#ffffff',
    fontWeight: '600',
  },
  nestedBlock: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  menuRowNestedHeader: {
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  menuRowNestedHeaderOpen: {
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  nestedHeaderText: {
    flex: 1,
    gap: 2,
  },
  nestedMeta: {
    fontSize: 12,
    color: '#9CA7B3',
    fontWeight: '500',
  },
  nestedList: {
    paddingLeft: 8,
    paddingRight: 8,
    paddingBottom: 8,
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  nestedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    marginTop: 4,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  nestedRowActive: {
    backgroundColor: 'rgba(13, 148, 136, 0.12)',
    borderColor: 'rgba(13, 148, 136, 0.35)',
  },
  nestedRowBullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#0D9488',
    marginRight: 10,
    opacity: 0.9,
  },
  nestedRowLabel: {
    flex: 1,
    fontSize: 14,
    color: '#D1D5DB',
    fontWeight: '500',
  },
  nestedRowLabelActive: {
    color: '#ffffff',
    fontWeight: '600',
  },
  nestedCheck: {
    marginLeft: 6,
  },
});
