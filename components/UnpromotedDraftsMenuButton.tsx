import { meetingApi } from '@/api/meetingApi';
import { showAppAlert } from '@/components/ui/AppAlert';
import { AppText } from '@/components/ui/AppText';
import { useDateLocaleTag } from '@/hooks/useDateLocaleTag';
import { useTranslation } from '@/hooks/useTranslation';
import { endActiveSessionIfSameDraftId } from '@/services/draftSessionBridge';
import { isCreatedAtOlderThanDays } from '@/utils/savedMeetingAge';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import {
    ActivityIndicator,
    InteractionManager,
    Pressable,
    ScrollView,
    StyleSheet,
    TouchableOpacity,
    View,
} from 'react-native';

export type UnpromotedDraftsMenuButtonProps = {
  /** Called when user picks a draft; same id as saved-meeting records. */
  onSelectDraftId: (meetingId: string) => void;
  /** Refresh parent list (e.g. Past Sessions) after a draft is deleted. */
  onDraftDeleted?: () => void;
  /**
   * Age threshold (full 24h periods from root `createdAt`) for this “clock” list: only drafts older than this many days.
   * `0` = no age filter (all unpromoted). Default `2` matches desktop stale drafts.
   */
  draftsStaleAfterDays?: number;
};

/** Same display rules as past-meeting list cards (history.tsx). */
function sessionTitleText(item: { preferredMeetingTitle?: string; title?: string }): string {
  const raw = item.preferredMeetingTitle || item.title;
  const name = raw != null ? String(raw).trim() : '';
  if (name && name !== 'Unsaved Meeting') return name;
  return 'Meeting Session';
}

function formatSessionDateTime(createdAt: string | undefined, localeTag: string) {
  const meetingDate = createdAt ? new Date(createdAt) : new Date();
  if (isNaN(meetingDate.getTime())) {
    return { formattedDate: '', formattedTime: '' };
  }
  const formattedDate = meetingDate.toLocaleDateString(localeTag, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timeOpts: Intl.DateTimeFormatOptions = {
    hour: 'numeric',
    minute: '2-digit',
  };
  if (localeTag.startsWith('en')) {
    timeOpts.hour12 = true;
  }
  const formattedTime = meetingDate.toLocaleTimeString(localeTag, timeOpts);
  return { formattedDate, formattedTime };
}

export function UnpromotedDraftsMenuButton({
  onSelectDraftId,
  onDraftDeleted,
  draftsStaleAfterDays = 2,
}: UnpromotedDraftsMenuButtonProps) {
  const { t } = useTranslation();
  const localeTag = useDateLocaleTag();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [meetings, setMeetings] = useState<any[]>([]);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [draftCount, setDraftCount] = useState<number | null>(null);

  const filterStaleRows = useCallback(
    (rows: any[]) => {
      if (draftsStaleAfterDays <= 0) return rows;
      return rows.filter((m) => isCreatedAtOlderThanDays(m?.createdAt, draftsStaleAfterDays));
    },
    [draftsStaleAfterDays]
  );

  const refreshDraftCount = useCallback(async () => {
    try {
      const data = await meetingApi.getUnpromotedSavedMeetings({
        page: 1,
        limit: 100,
      });
      const rows = data.meetings ?? [];
      const staleRows = filterStaleRows(rows);
      setDraftCount(staleRows.length);
    } catch {
      setDraftCount(null);
    }
  }, [draftsStaleAfterDays, filterStaleRows]);

  useFocusEffect(
    useCallback(() => {
      void refreshDraftCount();
    }, [refreshDraftCount])
  );

  const fetchDrafts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await meetingApi.getUnpromotedSavedMeetings({
        page: 1,
        limit: 100,
      });
      const rows = [...(data.meetings ?? [])].sort(
        (a, b) =>
          new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime()
      );
      const staleRows = filterStaleRows(rows);
      setMeetings(staleRows);
      setDraftCount(staleRows.length);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load drafts');
      setMeetings([]);
    } finally {
      setLoading(false);
    }
  }, [draftsStaleAfterDays, filterStaleRows]);

  const closeMenu = useCallback(() => {
    setOpen(false);
  }, []);

  const handlePick = useCallback(
    (id: string) => {
      closeMenu();
      onSelectDraftId(id);
    },
    [closeMenu, onSelectDraftId]
  );

  const handleDeletePress = useCallback(
    (id: string) => {
      // Close dropdown first so AppAlert is not stacked under open UI (RN can block touches / skip onPress).
      setOpen(false);
      InteractionManager.runAfterInteractions(() => {
        showAppAlert(
          'Delete this draft?',
          'This saved meeting will be removed. You can’t undo this.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Delete',
              style: 'destructive',
              onPress: async () => {
                setDeletingId(id);
                try {
                  await meetingApi.deleteSavedMeeting(id);
                  setMeetings((prev) => prev.filter((m) => String(m.id ?? m._id) !== id));
                  setDraftCount((c) => (c != null ? Math.max(0, c - 1) : c));
                  onDraftDeleted?.();
                  void refreshDraftCount();
                  void endActiveSessionIfSameDraftId(id).catch((err) =>
                    console.warn('[UnpromotedDrafts] session cleanup after delete', err)
                  );
                } catch (e) {
                  setTimeout(() => {
                    showAppAlert(
                      'Could not delete',
                      e instanceof Error ? e.message : 'Please try again.',
                      [{ text: 'OK' }],
                      { icon: <Ionicons name="warning-outline" size={44} color="#FFFFFF" /> }
                    );
                  }, 0);
                } finally {
                  setDeletingId(null);
                }
              },
            },
          ],
          { icon: <Ionicons name="trash-outline" size={44} color="#FFFFFF" /> }
        );
      });
    },
    [onDraftDeleted, refreshDraftCount]
  );

  const countLabel = draftCount == null ? '—' : String(draftCount);

  const onTriggerPress = useCallback(() => {
    if (open) {
      setOpen(false);
    } else {
      setOpen(true);
      void fetchDrafts();
    }
  }, [open, fetchDrafts]);

  const listBody =
    loading ? (
      <View style={styles.centerBox}>
        <ActivityIndicator size="small" color="#0D9488" />
      </View>
    ) : error ? (
      <View style={styles.centerBox}>
        <AppText style={styles.errorText}>{error}</AppText>
      </View>
    ) : meetings.length === 0 ? (
      <View style={styles.centerBox}>
        <AppText style={styles.emptyText}>
          {draftsStaleAfterDays <= 0
            ? 'No unsaved drafts.'
            : draftsStaleAfterDays === 2
              ? 'No unsaved drafts older than 2 days.'
              : `No unsaved drafts older than ${draftsStaleAfterDays} days.`}
        </AppText>
      </View>
    ) : (
      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {meetings.map((m) => {
          const id = m.id ?? m._id;
          if (!id) return null;
          const { formattedDate, formattedTime } = formatSessionDateTime(m.createdAt, localeTag);
          const dateTimeLine =
            formattedDate && formattedTime
              ? `${formattedDate} – ${formattedTime}`
              : formattedDate || '';

          return (
            <View key={String(id)} style={styles.dropdownRow}>
              <TouchableOpacity
                style={styles.dropdownRowMain}
                onPress={() => handlePick(String(id))}
                activeOpacity={0.85}
              >
                <AppText style={styles.dropdownTitle} numberOfLines={1}>
                  {sessionTitleText(m)}
                </AppText>
                {dateTimeLine ? (
                  <AppText style={styles.dropdownMeta} numberOfLines={1}>
                    {dateTimeLine}
                  </AppText>
                ) : null}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.deleteButton}
                onPress={() => handleDeletePress(String(id))}
                disabled={deletingId === String(id)}
                accessibilityRole="button"
                accessibilityLabel="Delete draft"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                {deletingId === String(id) ? (
                  <ActivityIndicator size="small" color="#9CA3AF" />
                ) : (
                  <Ionicons name="trash-outline" size={18} color="#9CA3AF" />
                )}
              </TouchableOpacity>
            </View>
          );
        })}
      </ScrollView>
    );

  return (
    <View style={styles.inlineRoot}>
      <View style={styles.draftSurface}>
        <Pressable
          onPress={onTriggerPress}
          style={({ pressed }) => [styles.triggerRow, pressed && styles.triggerRowPressed]}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={
            draftCount == null
              ? t('recentSessions.draftMeetings')
              : t('recentSessions.draftMeetingsA11yWithCount', { count: draftCount })
          }
          accessibilityHint={t('recentSessions.draftMeetingsA11yHint')}
        >
          <AppText style={styles.triggerTitle}>{t('recentSessions.draftMeetings')}</AppText>
          <View style={styles.triggerTrailing}>
            <View style={styles.countBadge}>
              <AppText style={styles.countBadgeText}>{countLabel}</AppText>
            </View>
            <Ionicons
              name={open ? 'chevron-up' : 'chevron-down'}
              size={20}
              color="#D7E9ED"
            />
          </View>
        </Pressable>

        {open ? <View style={styles.inlinePanel}>{listBody}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  inlineRoot: {
    alignSelf: 'stretch',
    marginBottom: 12,
    /**
     * Inset like Past Sessions search + list (`marginHorizontal` / `paddingHorizontal` 16).
     * Do not set `width: '100%'` here — with stretch + horizontal padding the inner block
     * matches the other columns; `width: '100%'` + margins only indents the left in practice.
     */
    paddingHorizontal: 16,
  },
  /** Same `borderRadius` as Past Sessions `filterPill` (4); clips trigger + dropdown. */
  draftSurface: {
    alignSelf: 'stretch',
    borderRadius: 4,
    overflow: 'hidden',
  },
  triggerRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  triggerRowPressed: {
    opacity: 0.92,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
  },
  triggerTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    marginRight: 12,
  },
  triggerTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  countBadge: {
    minWidth: 26,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: 'rgba(13, 148, 136, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadgeText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  inlinePanel: {
    alignSelf: 'stretch',
    maxHeight: 360,
    backgroundColor: '#0E0E0F',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  centerBox: {
    paddingVertical: 22,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    fontSize: 13,
    color: '#F87171',
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: '#9CA3AF',
    textAlign: 'center',
  },
  list: {
    alignSelf: 'stretch',
    maxHeight: 320,
  },
  listContent: {
    paddingBottom: 6,
  },
  dropdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  dropdownRowMain: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  dropdownTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  dropdownMeta: {
    marginTop: 4,
    fontSize: 12,
    color: '#9CA3AF',
  },
  deleteButton: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
    alignSelf: 'stretch',
  },
});
