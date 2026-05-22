/**
 * Live-meeting Ask AI: isolated provider + header chip next to Meeting Notes actions.
 * Uses the same SSE flow as desktop (AskAIPanel + /api/meeting/ai-stream).
 */

import { AskAIPanel, type AskAIPanelHandle } from '@/components/AskAIPanel';
import { AppText } from '@/components/ui/AppText';
import { useTranslation } from '@/hooks/useTranslation';
import { Ionicons } from '@expo/vector-icons';
import React, { createContext, useCallback, useContext, useMemo, useRef } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';

const ACCENT = '#0D9488';

type LiveAskAIContextValue = {
  open: () => void;
};

const LiveAskAIContext = createContext<LiveAskAIContextValue | null>(null);

export interface MeetingLiveAskAIProviderProps {
  meetingId: string | null | undefined;
  /** True while the live session UI is up (listening or paused); enables Ask AI streaming with current transcript. */
  sessionActive: boolean;
  bottomInset: number;
  /** When false, Ask AI input shows an English alert until there is transcript text. */
  hasTranscript?: boolean;
  children: React.ReactNode;
}

/**
 * Wraps the notepad subtree and mounts one AskAIPanel without the default bottom bar.
 */
export function MeetingLiveAskAIProvider({
  meetingId,
  sessionActive,
  bottomInset,
  hasTranscript,
  children,
}: MeetingLiveAskAIProviderProps) {
  const { t } = useTranslation();
  const panelRef = useRef<AskAIPanelHandle>(null);
  const open = useCallback(() => {
    panelRef.current?.open();
  }, []);

  const ctx = useMemo(() => ({ open }), [open]);

  return (
    <LiveAskAIContext.Provider value={ctx}>
      {children}
      <AskAIPanel
        key={meetingId ? String(meetingId) : 'no-meeting'}
        ref={panelRef}
        meetingId={meetingId}
        sessionActive={sessionActive}
        showFixedTrigger={false}
        bottomInset={bottomInset}
        hasTranscript={hasTranscript}
        inputPlaceholder={t('askAI.askAboutMeeting')}
      />
    </LiveAskAIContext.Provider>
  );
}

export interface MeetingLiveAskAIHeaderButtonProps {
  /** When false, nothing is rendered (e.g. sheet minimized). */
  visible: boolean;
}

/**
 * Compact "Ask AI" control: sparkles + label, aligned with Meeting Notes camera chip.
 */
export function MeetingLiveAskAIHeaderButton({ visible }: MeetingLiveAskAIHeaderButtonProps) {
  const { t } = useTranslation();
  const ctx = useContext(LiveAskAIContext);
  if (!visible || !ctx) {
    return null;
  }

  return (
    <TouchableOpacity
      style={styles.askAiChip}
      onPress={ctx.open}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={t('askAI.askAI')}
    >
      <Ionicons name="sparkles" size={16} color={ACCENT} />
      <AppText style={styles.askAiChipText}>{t('askAI.askAI')}</AppText>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  askAiChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 16,
    backgroundColor: 'rgba(13, 148, 136, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(13, 148, 136, 0.4)',
  },
  askAiChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: ACCENT,
  },
});
