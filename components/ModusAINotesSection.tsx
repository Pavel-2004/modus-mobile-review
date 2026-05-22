import type { FormattedPromptNoteEntry } from '@/api/meetingApi';
import { summaryPromptsApi } from '@/api/summaryPromptsApi';
import { useTranslation } from '@/hooks/useTranslation';
import { getTranslatedSummaryPromptDisplayName } from '@/utils/getTranslatedSummaryPromptDisplayName';
import { AINotesMarkdown } from '@/components/AINotesMarkdown';
import {
  ModusNotesSourcePicker,
  type ModusNotesSourceSelection,
} from '@/components/ModusNotesSourcePicker';
import { ShimmerLines } from '@/components/ContentSkeletonShimmer';
import { AppText } from '@/components/ui/AppText';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

/** Default view: latest template-generated note by `createdAt`; if no history, summary AI notes. */
function resolveNewestGeneratedSelection(
  hasSummary: boolean,
  groups: Map<string, FormattedPromptNoteEntry[]>
): ModusNotesSourceSelection {
  let bestTime = -Infinity;
  let best: { promptId: string; versionIndex: number } | null = null;

  for (const [promptId, arr] of groups) {
    for (let versionIndex = 0; versionIndex < arr.length; versionIndex++) {
      const entry = arr[versionIndex];
      const t = new Date(entry.createdAt).getTime();
      if (Number.isNaN(t)) continue;
      if (t > bestTime) {
        bestTime = t;
        best = { promptId, versionIndex };
      }
    }
  }

  if (best !== null) {
    return { kind: 'prompt', promptId: best.promptId, versionIndex: best.versionIndex };
  }

  const firstPid = [...groups.keys()][0];
  if (firstPid) {
    const arr = groups.get(firstPid);
    if (arr?.length) return { kind: 'prompt', promptId: firstPid, versionIndex: 0 };
  }

  if (hasSummary) return { kind: 'summary' };
  return { kind: 'summary' };
}

export interface ModusAINotesSectionProps {
  /** Used for “new” badge persistence (e.g. past meeting id or summary meeting id) */
  meetingScopeId: string;
  formattedAINotes?: string | null;
  formattedPromptNotesHistory?: FormattedPromptNoteEntry[] | null;
  speakerLabels?: Record<string, string> | null;
  /** Row title (e.g. emoji + Modus's notes) */
  title?: string;
  /** Enhance notes button (or loading state) */
  enhanceSlot: React.ReactNode;
  /** Show shimmer until first streamed Modus note arrives */
  loadingSkeleton?: boolean;
  /** Title comes from parent card (`summarySectionHeading`); only render Enhance / picker row */
  summaryCardLayout?: boolean;
}

export function ModusAINotesSection({
  meetingScopeId,
  formattedAINotes,
  formattedPromptNotesHistory,
  speakerLabels,
  title = "🤖 Modus's notes",
  enhanceSlot,
  loadingSkeleton = false,
  summaryCardLayout = false,
}: ModusAINotesSectionProps) {
  const { t } = useTranslation();
  const [titleById, setTitleById] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    summaryPromptsApi
      .list()
      .then((list) => {
        if (cancelled) return;
        const map: Record<string, string> = {};
        for (const p of list) {
          map[p._id] = getTranslatedSummaryPromptDisplayName({ _id: p._id, name: p.name }, t);
        }
        setTitleById(map);
      })
      .catch(() => {
        if (!cancelled) setTitleById({});
      });
    return () => {
      cancelled = true;
    };
  }, [t]);

  const groups = useMemo(() => {
    const m = new Map<string, FormattedPromptNoteEntry[]>();
    for (const e of formattedPromptNotesHistory ?? []) {
      const arr = m.get(e.summaryPromptId) ?? [];
      arr.push(e);
      m.set(e.summaryPromptId, arr);
    }
    for (const arr of m.values()) {
      arr.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    return m;
  }, [formattedPromptNotesHistory]);

  const promptOrder = useMemo(() => {
    const seen = new Set<string>();
    const order: string[] = [];
    for (const e of formattedPromptNotesHistory ?? []) {
      if (seen.has(e.summaryPromptId)) continue;
      seen.add(e.summaryPromptId);
      order.push(e.summaryPromptId);
    }
    return order;
  }, [formattedPromptNotesHistory]);

  const hasSummary = !!formattedAINotes?.trim();
  const hasMultiVersion = useMemo(
    () => [...groups.values()].some((arr) => arr.length > 1),
    [groups]
  );
  const showPicker =
    (hasSummary && promptOrder.length >= 1) || promptOrder.length > 1 || hasMultiVersion;

  const preferredSelection = useMemo(
    () => resolveNewestGeneratedSelection(hasSummary, groups),
    [hasSummary, groups]
  );

  const historyContentKey = useMemo(() => {
    const h = formattedPromptNotesHistory ?? [];
    return h.map((e) => `${e.summaryPromptId}:${e.createdAt}`).join('|');
  }, [formattedPromptNotesHistory]);

  const [picked, setPicked] = useState<ModusNotesSourceSelection | null>(null);
  const prevHistoryKeyRef = useRef<string>('');

  useEffect(() => {
    if (prevHistoryKeyRef.current !== historyContentKey) {
      prevHistoryKeyRef.current = historyContentKey;
      setPicked(null);
    }
  }, [historyContentKey]);

  const selection = useMemo((): ModusNotesSourceSelection => {
    const candidate = picked ?? preferredSelection;
    if (candidate.kind === 'summary') {
      return hasSummary ? candidate : preferredSelection;
    }
    const list = groups.get(candidate.promptId);
    if (list?.length) {
      const idx = Math.min(candidate.versionIndex, list.length - 1);
      return { kind: 'prompt', promptId: candidate.promptId, versionIndex: idx };
    }
    return preferredSelection;
  }, [picked, preferredSelection, hasSummary, groups]);

  const activeMarkdown = useMemo(() => {
    if (selection.kind === 'summary') {
      return formattedAINotes?.trim() ?? '';
    }
    const list = groups.get(selection.promptId) ?? [];
    const entry = list[selection.versionIndex];
    return entry?.content?.trim() ?? '';
  }, [selection, formattedAINotes, groups]);

  const onChangeSelection = useCallback((next: ModusNotesSourceSelection) => {
    setPicked(next);
  }, []);

  const tabs = useMemo(() => {
    const out: { key: string }[] = [];
    if (hasSummary) out.push({ key: 'summary' });
    for (const id of promptOrder) out.push({ key: `prompt:${id}` });
    return out;
  }, [hasSummary, promptOrder]);

  const headRowStyle = summaryCardLayout ? styles.subheadRowSummaryCard : styles.subheadRow;

  if (
    loadingSkeleton &&
    !hasSummary &&
    promptOrder.length === 0
  ) {
    return (
      <View style={styles.wrap}>
        <View style={headRowStyle}>
          {!summaryCardLayout ? (
            <>
              <AppText style={styles.subheading}>{title}</AppText>
              <View style={styles.actionsRow}>{enhanceSlot}</View>
            </>
          ) : (
            <View style={styles.actionsRow}>{enhanceSlot}</View>
          )}
        </View>
        <ShimmerLines lines={6} />
      </View>
    );
  }

  if (tabs.length === 0) {
    return (
      <View style={styles.wrap}>
        <View style={headRowStyle}>
          {!summaryCardLayout ? (
            <>
              <AppText style={styles.subheading}>{title}</AppText>
              <View style={styles.actionsRow}>{enhanceSlot}</View>
            </>
          ) : (
            <View style={styles.actionsRow}>{enhanceSlot}</View>
          )}
        </View>
        <AppText style={styles.emptyHint}>
          No Modus notes yet. Tap Enhance to generate a version.
        </AppText>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <View style={headRowStyle}>
        {!summaryCardLayout ? <AppText style={styles.subheading}>{title}</AppText> : null}
        <View style={styles.actionsRow}>
          {enhanceSlot}
          <ModusNotesSourcePicker
            meetingScopeId={meetingScopeId}
            formattedAINotes={formattedAINotes}
            formattedPromptNotesHistory={formattedPromptNotesHistory}
            promptTitleById={titleById}
            selection={selection}
            onChangeSelection={onChangeSelection}
            visible={showPicker}
          />
        </View>
      </View>
      <AINotesMarkdown formattedAINotes={activeMarkdown} speakerLabels={speakerLabels ?? undefined} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 0,
  },
  subheadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  subheadRowSummaryCard: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  subheading: {
    color: '#E5E7EB',
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
    flexShrink: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  emptyHint: {
    color: 'rgba(229, 231, 235, 0.55)',
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
});
