/**
 * AskAIPanel - Chat por streaming (SSE) para preguntas sobre el transcript de una reunión.
 * Incluye chips de recetas (summary prompts) arriba del input: al tocar, el prompt se inserta en el input.
 */

import { meetingApi } from '@/api/meetingApi';
import { summaryPromptsApi, type SummaryPrompt } from '@/api/summaryPromptsApi';
import { AppText } from '@/components/ui/AppText';
import { theme } from '@/constants/Theme';
import { useTranslation } from '@/hooks/useTranslation';
import { getTranslatedSummaryPromptDisplayName } from '@/utils/getTranslatedSummaryPromptDisplayName';
import { Ionicons } from '@expo/vector-icons';
import type { BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetFooter,
  BottomSheetScrollView,
  BottomSheetTextInput,
  type BottomSheetFooterProps,
} from '@gorhom/bottom-sheet';
import * as Lucide from 'lucide-react-native';
import { ChevronRight, MessageCircle } from 'lucide-react-native';
import React, {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const ACCENT_GREEN = '#0D9488';
const BG_APP = '#0A0A0A';
const TEXT_PRIMARY = '#D1D5DB';
const TEXT_SECONDARY = '#9CA3AF';
const BUBBLE_AI_BG = 'rgba(13, 148, 136, 0.2)';

const TRANSCRIPT_HINT_MS = 4500;

const markdownStyles = StyleSheet.create({
  body: { color: TEXT_PRIMARY, fontSize: 15, lineHeight: 22, marginBottom: 0 },
  paragraph: { color: TEXT_PRIMARY, fontSize: 15, lineHeight: 22, marginBottom: 0 },
  textgroup: { color: TEXT_PRIMARY },
  strong: { color: TEXT_PRIMARY, fontWeight: '700' as const },
  em: { fontStyle: 'italic' as const, color: TEXT_PRIMARY },
  list_item: { color: TEXT_PRIMARY, fontSize: 15, lineHeight: 22, marginBottom: 4 },
  bullet_list: { marginBottom: 8 },
  ordered_list: { marginBottom: 8 },
  code_inline: { backgroundColor: 'rgba(255,255,255,0.12)', color: '#57d6d2', paddingHorizontal: 4, paddingVertical: 2, borderRadius: 4, fontSize: 14 },
  blockquote: { borderLeftColor: ACCENT_GREEN, borderLeftWidth: 4, paddingLeft: 12, marginVertical: 8, color: TEXT_SECONDARY },
  heading1: { color: TEXT_PRIMARY, fontSize: 17, fontWeight: '700' as const, marginTop: 10, marginBottom: 6 },
  heading2: { color: TEXT_PRIMARY, fontSize: 16, fontWeight: '700' as const, marginTop: 8, marginBottom: 4 },
  heading3: { color: TEXT_PRIMARY, fontSize: 15, fontWeight: '600' as const, marginTop: 6, marginBottom: 4 },
});

/** Preprocess content so Markdown parses **bold** and *italic* correctly. */
function prepareMarkdownContent(raw: string): string {
  return raw
    .replace(/\\\*/g, '*')  // unescape \* to *
    .replace(/[\u2217\uFF0A\u204E]/g, '*')  // Unicode asterisk variants to ASCII
    .replace(/\*\*\s+/g, '**')   // "** bold" -> "**bold" (CommonMark: no space after **)
    .replace(/\s+\*\*/g, '**')   // "bold **" -> "bold**" (no space before **)
    .replace(/\*\s+/g, '*')      // "* italic" -> "*italic"
    .replace(/\s+\*/g, '*');    // "italic *" -> "italic*"
}

/** Fallback: strip ** and * to avoid showing asterisks literally when regex doesn't match. */
function stripMarkdownAsterisks(text: string): string {
  return text
    .replace(/\*\*([\s\S]*?)\*\*/g, '$1')
    .replace(/\*([^*\n]*?)\*/g, '$1')
    .replace(/__([\s\S]*?)__/g, '$1')
    .replace(/_([^_\n]*?)_/g, '$1');
}

/** Custom rules to force **bold** and *italic* to render with correct styles (fixes asterisks showing literally). */
const markdownRules = {
  strong: (node: { key?: string }, children: React.ReactNode) => (
    <Text key={node.key} style={[markdownStyles.body, markdownStyles.strong]}>
      {children}
    </Text>
  ),
  em: (node: { key?: string }, children: React.ReactNode) => (
    <Text key={node.key} style={[markdownStyles.body, markdownStyles.em]}>
      {children}
    </Text>
  ),
};

/** Renders **bold**, __bold__, *italic*, _italic_ via regex; ensures asterisks never show literally. */
function InlineMarkdownFormatted({ content }: { content: string }) {
  // Process italic within a string (used for plain text and for inner of bold)
  const renderWithItalic = (text: string, keyPrefix: string, baseStyle: object): React.ReactNode[] => {
    const out: React.ReactNode[] = [];
    const reItalic = /(\*[^*\n]+?\*|_[^_\n]+?_)/g;
    let m;
    let last = 0;
    let j = 0;
    while ((m = reItalic.exec(text)) !== null) {
      if (m.index > last) {
        out.push(<Text key={`${keyPrefix}-p-${j++}`} style={baseStyle}>{text.slice(last, m.index)}</Text>);
      }
      const inner = m[1].startsWith('*') ? m[1].slice(1, -1) : m[1].slice(1, -1);
      out.push(<Text key={`${keyPrefix}-i-${j++}`} style={[baseStyle, markdownStyles.em]}>{inner}</Text>);
      last = reItalic.lastIndex;
    }
    if (last < text.length) {
      out.push(<Text key={`${keyPrefix}-p-${j}`} style={baseStyle}>{text.slice(last)}</Text>);
    }
    return out.length > 0 ? out : [<Text key={`${keyPrefix}-0`} style={baseStyle}>{text}</Text>];
  };

  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  const re = /(\*\*[\s\S]*?\*\*|__[\s\S]*?__|\*[^*\n]+?\*|_[^_\n]+?_)/g;
  let match;
  let i = 0;
  while ((match = re.exec(content)) !== null) {
    if (match.index > lastIndex) {
      parts.push(...renderWithItalic(content.slice(lastIndex, match.index), `t-${i++}`, markdownStyles.body));
    }
    const seg = match[1];
    if (seg.startsWith('**') || seg.startsWith('__')) {
      const inner = seg.slice(2, -2);
      parts.push(<Text key={`b-${i++}`} style={[markdownStyles.body, markdownStyles.strong]}>{renderWithItalic(inner, `bi-${i}`, markdownStyles.strong)}</Text>);
    } else {
      const inner = seg.startsWith('*') ? seg.slice(1, -1) : seg.slice(1, -1);
      parts.push(<Text key={`e-${i++}`} style={[markdownStyles.body, markdownStyles.em]}>{inner}</Text>);
    }
    lastIndex = re.lastIndex;
  }
  if (lastIndex < content.length) {
    parts.push(...renderWithItalic(content.slice(lastIndex), `t-${i}`, markdownStyles.body));
  }
  if (parts.length === 0 && content) {
    return <Text style={markdownStyles.body}>{stripMarkdownAsterisks(content)}</Text>;
  }
  return <Text style={markdownStyles.body}>{parts}</Text>;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  isStreaming?: boolean;
  /** Si existe, el mensaje usuario se renderiza como pill (icono + nombre) */
  summaryPrompt?: { name: string; icon: string; _id?: string };
}

export interface AskAIPanelProps {
  meetingId: string | null | undefined;
  bottomInset?: number;
  inputPlaceholder?: string;
  /** When false, the bottom "Ask AI" bar is hidden (e.g. embedded trigger in Meeting Notepad). Default true. */
  showFixedTrigger?: boolean;
  /** Live meeting: pass false only when there is no active session; default true (summary / meeting-details). */
  sessionActive?: boolean;
  /** Dimmed scrim behind the sheet (e.g. meeting summary modal). */
  showBackdrop?: boolean;
  /**
   * When `false`, the input and prompt chips are disabled and tapping them explains that a transcript is required.
   * When `undefined`, no transcript gate (backward compatible).
   */
  hasTranscript?: boolean;
}

export interface AskAIPanelHandle {
  open: () => void;
  close: () => void;
}

/** Footer context: draft text lives in `AskAIFooterInner` so parent does not re-render on every keystroke (keeps keyboard aligned with BottomSheet). */
type AskAIFooterContextValue = {
  inputPlaceholder: string;
  canStream: boolean;
  isStreaming: boolean;
  submitDraft: (trimmedQuestion: string) => void;
  handlePromptTap: (p: SummaryPrompt) => void;
  prompts: SummaryPrompt[];
  promptsScrollRef: React.RefObject<ScrollView | null>;
  toPascalCase: (str: string) => string;
  /** Expand sheet to top snap so the footer stays above the keyboard. */
  onFooterInputFocus: () => void;
  /** Explicit `false` when backend has no transcript lines yet. */
  hasTranscript?: boolean;
  /** Shows inline hint in chat body (timed); triggered from footer when transcript is missing. */
  requestTranscriptHint: () => void;
};

const AskAIFooterContext = createContext<AskAIFooterContextValue | null>(null);

function AskAIFooterInner() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const ctx = useContext(AskAIFooterContext);
  const [inputText, setInputText] = useState('');

  const sendMessage = useCallback(() => {
    if (!ctx) return;
    const q = inputText.trim();
    if (!q || ctx.isStreaming || !ctx.canStream) return;
    ctx.submitDraft(q);
    setInputText('');
    if (Platform.OS === 'android') Keyboard.dismiss();
  }, [ctx, inputText]);

  if (!ctx) return null;

  const {
    inputPlaceholder,
    canStream,
    isStreaming,
    handlePromptTap,
    prompts,
    promptsScrollRef,
    toPascalCase,
    hasTranscript,
    requestTranscriptHint,
  } = ctx;

  const transcriptBlocked = hasTranscript === false;
  const inputEditable = canStream && !transcriptBlocked;

  return (
    <View style={[styles.footerContainer, { paddingBottom: insets.bottom }]}>
      {prompts.length > 0 && (
        <View style={styles.promptsRow}>
          <ScrollView
            ref={promptsScrollRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.promptsScrollContent}
          >
            {prompts.map((p) => {
              const iconName = toPascalCase(p.icon || 'file-text');
              const IconComp =
                (Lucide as unknown as Record<string, React.ComponentType<{ size?: number; color?: string }>>)[
                  iconName
                ] ?? Lucide.FileText;
              return (
                <TouchableOpacity
                  key={p._id}
                  style={[styles.promptChip, (!canStream || transcriptBlocked) && styles.promptChipDisabled]}
                  onPress={() => {
                    if (transcriptBlocked) {
                      requestTranscriptHint();
                      return;
                    }
                    handlePromptTap(p);
                  }}
                  activeOpacity={0.7}
                  disabled={!canStream || isStreaming}
                >
                  <IconComp size={14} color={TEXT_SECONDARY} />
                  <AppText style={styles.promptChipText} numberOfLines={1}>
                    {getTranslatedSummaryPromptDisplayName({ _id: p._id, name: p.name }, t)}
                  </AppText>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          <TouchableOpacity
            style={styles.promptsArrowHint}
            onPress={() => promptsScrollRef.current?.scrollToEnd({ animated: true })}
            activeOpacity={0.7}
          >
            <ChevronRight size={18} color={TEXT_SECONDARY} />
          </TouchableOpacity>
        </View>
      )}
      <View style={styles.inputRow}>
        <View style={styles.inputFieldWrap}>
          {transcriptBlocked ? (
            <Pressable
              style={styles.inputBlockedOverlay}
              onPress={() => requestTranscriptHint()}
              accessibilityRole="button"
              accessibilityLabel={t('askAI.transcriptionRequired')}
            />
          ) : null}
          <BottomSheetTextInput
            value={inputText}
            onChangeText={setInputText}
            placeholder={inputPlaceholder}
            placeholderTextColor={TEXT_SECONDARY}
            style={[theme.typography.body, styles.input]}
            multiline
            maxLength={2000}
            editable={inputEditable}
            pointerEvents={transcriptBlocked ? 'none' : 'auto'}
            onFocus={() => {
              if (transcriptBlocked) {
                requestTranscriptHint();
                return;
              }
              ctx.onFooterInputFocus();
            }}
            onSubmitEditing={sendMessage}
          />
        </View>
        <TouchableOpacity
          style={[
            styles.sendButton,
            (!inputText.trim() || isStreaming || !canStream || transcriptBlocked) && styles.sendButtonDisabled,
          ]}
          onPress={() => {
            if (transcriptBlocked) {
              requestTranscriptHint();
              return;
            }
            sendMessage();
          }}
          disabled={isStreaming || !canStream || (!inputText.trim() && !transcriptBlocked)}
        >
          {isStreaming ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

export const AskAIPanel = forwardRef<AskAIPanelHandle, AskAIPanelProps>(function AskAIPanel(
  {
    meetingId,
    bottomInset = 0,
    inputPlaceholder: inputPlaceholderProp,
    showFixedTrigger = true,
    sessionActive = true,
    showBackdrop = false,
    hasTranscript,
  },
  ref
) {
  const { t } = useTranslation();
  const resolvedPlaceholder = inputPlaceholderProp ?? t('askAI.askAboutMeeting');
  const insets = useSafeAreaInsets();
  const bottomSheetRef = useRef<BottomSheet>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [prompts, setPrompts] = useState<SummaryPrompt[]>([]);
  const promptsScrollRef = useRef<ScrollView>(null);
  const chatScrollRef = useRef<ScrollView>(null);
  const [transcriptHintVisible, setTranscriptHintVisible] = useState(false);
  const transcriptHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hasMeetingId = Boolean(meetingId);
  const canStream = Boolean(meetingId) && sessionActive;

  const requestTranscriptHint = useCallback(() => {
    if (hasTranscript !== false) return;
    setTranscriptHintVisible(true);
    if (transcriptHintTimerRef.current) clearTimeout(transcriptHintTimerRef.current);
    transcriptHintTimerRef.current = setTimeout(() => {
      setTranscriptHintVisible(false);
      transcriptHintTimerRef.current = null;
    }, TRANSCRIPT_HINT_MS);
    requestAnimationFrame(() => {
      const scroll = chatScrollRef.current;
      if (!scroll) return;
      if (messages.length === 0) scroll.scrollTo({ y: 0, animated: true });
      else scroll.scrollToEnd({ animated: true });
    });
  }, [hasTranscript, messages.length]);

  useEffect(() => {
    if (hasTranscript !== false) setTranscriptHintVisible(false);
  }, [hasTranscript]);

  useEffect(
    () => () => {
      if (transcriptHintTimerRef.current) clearTimeout(transcriptHintTimerRef.current);
    },
    []
  );

  useImperativeHandle(
    ref,
    () => ({
      open: () => bottomSheetRef.current?.expand(),
      close: () => bottomSheetRef.current?.close(),
    }),
    []
  );

  useEffect(() => {
    summaryPromptsApi.list().then(setPrompts).catch(() => setPrompts([]));
  }, []);

  const toPascalCase = useCallback((str: string) => {
    return str.split('-').map(s => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()).join('');
  }, []);

  const sendQuestion = useCallback(async (
    displayText: string,
    questionToSend: string,
    summaryPrompt?: { name: string; icon: string; _id?: string }
  ) => {
    if (!questionToSend.trim() || !meetingId || isStreaming) return;
    if (hasTranscript === false) {
      requestTranscriptHint();
      return;
    }
    if (!canStream) {
      const userId = `user-${Date.now()}`;
      const assistantId = `ai-${Date.now() + 1}`;
      setMessages((prev) => [
        ...prev,
        {
          id: userId,
          role: 'user',
          content: displayText,
          ...(summaryPrompt && { summaryPrompt }),
        },
        {
          id: assistantId,
          role: 'assistant',
          content: t('askAI.sessionInactiveReply'),
          isStreaming: false,
        },
      ]);
      return;
    }

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: displayText,
      ...(summaryPrompt && { summaryPrompt }),
    };
    setMessages((prev) => [...prev, userMsg]);

    const assistantId = `ai-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: assistantId, role: 'assistant', content: '', isStreaming: true },
    ]);

    setIsStreaming(true);
    abortRef.current = new AbortController();

    let accumulated = '';
    let flushTimeout: ReturnType<typeof setTimeout> | null = null;
    let lastFlushLen = 0;
    const FLUSH_MS = 40;
    const CHARS_PER_FLUSH = 3; // reveal a few chars at a time for typing effect when data arrives in bursts
    const flushToUI = () => {
      flushTimeout = null;
      const trimmed = accumulated.trim();
      const len = trimmed.length;
      if (len <= lastFlushLen) return;
      lastFlushLen = len;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: trimmed, isStreaming: true }
            : m
        )
      );
    };
    await meetingApi.streamAi(
      meetingId,
      questionToSend,
      {
        onToken: (token) => {
          const needsSpace = accumulated && !token.startsWith(' ') && !/^[.,!?;:'")\]]/.test(token);
          accumulated += (needsSpace ? ' ' : '') + token;
          // Trim leading/trailing spaces so they don't create extra gaps in the bubble
          if (accumulated.length > 0) accumulated = accumulated.trimStart();
          if (!flushTimeout) {
            flushTimeout = setTimeout(flushToUI, FLUSH_MS);
          }
        },
        onDone: () => {
          if (flushTimeout) {
            clearTimeout(flushTimeout);
            flushTimeout = null;
          }
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, content: accumulated.trim(), isStreaming: false } : m
            )
          );
          setIsStreaming(false);
          abortRef.current = null;
        },
        onError: (err) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: err || t('alerts.somethingWentWrong'), isStreaming: false }
                : m
            )
          );
          setIsStreaming(false);
          abortRef.current = null;
        },
      },
      { signal: abortRef.current?.signal }
    );
  }, [meetingId, isStreaming, canStream, hasTranscript, requestTranscriptHint, t]);

  const handlePromptTap = useCallback((p: SummaryPrompt) => {
    if (!hasMeetingId || isStreaming) return;
    if (hasTranscript === false) {
      requestTranscriptHint();
      return;
    }
    sendQuestion(p.name, p.prompt || '', { _id: p._id, name: p.name, icon: p.icon });
  }, [hasMeetingId, isStreaming, hasTranscript, requestTranscriptHint, sendQuestion]);

  const disabledMessage =
    showFixedTrigger && !hasMeetingId
      ? t('askAI.saveMeetingFirstToAsk')
      : showFixedTrigger && hasMeetingId && !sessionActive
        ? t('askAI.streamsWhileRecording')
        : null;

  // Snap points: máx 94% para no tapar hora/status bar
  const snapPoints = useMemo(() => ['52%', '92%'], []);

  /** extend: sheet to max snap when keyboard opens. Android uses gorhom footer bottomInset (no manual translate). */
  const sheetKeyboardBehavior = 'extend' as const;
  const sheetKeyboardBlurBehavior = 'restore' as const;
  const sheetBottomInset = insets.bottom;

  const onFooterInputFocus = useCallback(() => {
    bottomSheetRef.current?.snapToIndex(1);
  }, []);

  const openPanel = useCallback(() => {
    bottomSheetRef.current?.expand();
  }, []);

  const closePanel = useCallback(() => {
    Keyboard.dismiss();
    bottomSheetRef.current?.close();
  }, []);

  const submitDraft = useCallback(
    (question: string) => {
      const q = question.trim();
      if (!q || !meetingId || isStreaming) return;
      sendQuestion(q, q);
    },
    [meetingId, isStreaming, sendQuestion]
  );

  const footerContextValue = useMemo<AskAIFooterContextValue>(
    () => ({
      inputPlaceholder: resolvedPlaceholder,
      canStream,
      isStreaming,
      submitDraft,
      handlePromptTap,
      prompts,
      promptsScrollRef,
      toPascalCase,
      onFooterInputFocus,
      hasTranscript,
      requestTranscriptHint,
    }),
    [
      resolvedPlaceholder,
      canStream,
      isStreaming,
      submitDraft,
      handlePromptTap,
      prompts,
      toPascalCase,
      onFooterInputFocus,
      hasTranscript,
      requestTranscriptHint,
    ]
  );

  const renderHandle = useCallback(
    () => (
      <View style={styles.handleContainer}>
        <View style={styles.dragHandle} />
      </View>
    ),
    []
  );

  const renderBackdrop = useCallback(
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

  const renderFooter = useCallback(
    (props: BottomSheetFooterProps) => {
      if (Platform.OS === 'android') {
        return (
          <BottomSheetFooter {...props}>
            <AskAIFooterInner />
          </BottomSheetFooter>
        );
      }
      return (
        <BottomSheetFooter {...props} bottomInset={0}>
          <AskAIFooterInner />
        </BottomSheetFooter>
      );
    },
    []
  );

  return (
    <>
      {showFixedTrigger ? (
        <View style={[styles.fixedBarWrapper, { paddingBottom: Math.max(insets.bottom, 12) + bottomInset }]}>
          <View style={styles.fixedBarInner}>
            <TouchableOpacity
              style={[
                styles.askAiButton,
                !hasMeetingId && styles.askAiButtonDisabled,
              ]}
              onPress={hasMeetingId ? openPanel : undefined}
              disabled={!hasMeetingId}
              activeOpacity={0.8}
            >
              <MessageCircle
                size={22}
                color={hasMeetingId ? '#FFFFFF' : TEXT_SECONDARY}
                strokeWidth={2}
              />
              <AppText
                style={[
                  styles.askAiButtonText,
                  !hasMeetingId && styles.askAiButtonTextDisabled,
                ]}
              >
                {t('askAI.askAI')}
              </AppText>
            </TouchableOpacity>
            {disabledMessage && (
              <AppText style={styles.disabledHint}>{disabledMessage}</AppText>
            )}
          </View>
        </View>
      ) : null}

      <AskAIFooterContext.Provider value={footerContextValue}>
      <BottomSheet
        ref={bottomSheetRef}
        index={-1}
        snapPoints={snapPoints}
        enablePanDownToClose={true}
        handleComponent={renderHandle}
        footerComponent={renderFooter}
        backgroundStyle={styles.sheetBackground}
        bottomInset={sheetBottomInset}
        enableDynamicSizing={false}
        keyboardBehavior={sheetKeyboardBehavior}
        keyboardBlurBehavior={sheetKeyboardBlurBehavior}
        android_keyboardInputMode="adjustPan"
        backdropComponent={showBackdrop ? renderBackdrop : undefined}
      >
        <View
          style={[
            styles.content,
            {
              paddingTop: Math.max(4, insets.top - 35),
              paddingBottom: Math.min(insets.bottom, 8),
            },
          ]}
        >
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.headerIcon}>
                <Ionicons name="sparkles" size={18} color={ACCENT_GREEN} />
              </View>
              <View>
                <AppText style={styles.headerTitle}>{t('askAI.askAI')}</AppText>
                <AppText style={styles.headerSubtitle}>{t('askAI.meetingContextOnly')}</AppText>
              </View>
            </View>
            <TouchableOpacity onPress={closePanel} style={styles.closeButton}>
              <Ionicons name="chevron-down" size={24} color={ACCENT_GREEN} />
            </TouchableOpacity>
          </View>

          <BottomSheetScrollView
            ref={chatScrollRef}
            style={styles.chatScroll}
            contentContainerStyle={[styles.chatContent, styles.chatContentGrow]}
            enableFooterMarginAdjustment
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          >
            <Pressable
              accessibilityRole="none"
              onPress={Keyboard.dismiss}
              style={styles.chatTapDismissArea}
            >
              {messages.length === 0 ? (
                <View style={styles.emptyState}>
                  <Ionicons name="chatbubbles-outline" size={48} color="#FFFFFF" />
                  <AppText style={styles.emptyText}>{t('askAI.askQuestions')}</AppText>
                  {transcriptHintVisible && hasTranscript === false ? (
                    <View style={styles.transcriptRequiredHintBox} accessibilityLiveRegion="polite">
                      <Ionicons name="information-circle" size={22} color={ACCENT_GREEN} />
                      <View style={styles.transcriptRequiredHintTextCol}>
                        <AppText style={styles.transcriptRequiredHintTitle}>
                          {t('askAI.noTranscriptYet')}
                        </AppText>
                        <AppText style={styles.transcriptRequiredHintBody}>
                          {t('askAI.noTranscriptHintBody')}
                        </AppText>
                      </View>
                    </View>
                  ) : null}
                </View>
              ) : (
                <>
                  {messages.map((msg) => (
                    <View
                      key={msg.id}
                      style={[
                        styles.messageRow,
                        msg.role === 'user' ? styles.messageRowUser : styles.messageRowAi,
                      ]}
                    >
                      {msg.role === 'assistant' && (
                        <AppText style={styles.messageLabel}>{t('askAI.modusAI')}</AppText>
                      )}
                      {msg.role === 'user' && (
                        <AppText style={styles.messageLabelUser}>{t('askAI.you')}</AppText>
                      )}
                      {msg.role === 'user' && msg.summaryPrompt ? (
                        <View style={styles.bubblePill}>
                          {(() => {
                            const iconName = toPascalCase(msg.summaryPrompt.icon || 'file-text');
                            const IconComp = (Lucide as unknown as Record<string, React.ComponentType<{ size?: number; color?: string }>>)[iconName] ?? Lucide.FileText;
                            return (
                              <>
                                <IconComp size={14} color={TEXT_SECONDARY} />
                                <AppText style={styles.promptChipText} numberOfLines={1}>
                                  {getTranslatedSummaryPromptDisplayName(
                                    { _id: msg.summaryPrompt._id, name: msg.summaryPrompt.name },
                                    t
                                  )}
                                </AppText>
                              </>
                            );
                          })()}
                        </View>
                      ) : (
                        <View
                          style={[
                            styles.bubble,
                            msg.role === 'user' ? styles.bubbleUser : styles.bubbleAi,
                          ]}
                        >
                          {msg.role === 'assistant' ? (
                            <View style={styles.bubbleMarkdownWrap}>
                              {(msg.content?.trim() ?? '').length > 0 ? (
                                <>
                                  <View style={styles.markdownContent}>
                                    <InlineMarkdownFormatted content={prepareMarkdownContent(msg.content.trim())} />
                                  </View>
                                  {msg.isStreaming && <View style={styles.cursor} />}
                                </>
                              ) : msg.isStreaming ? (
                                <View style={styles.cursorOnly} />
                              ) : null}
                            </View>
                          ) : (
                            <AppText
                              style={[
                                styles.bubbleText,
                                styles.bubbleTextUser,
                              ]}
                            >
                              {msg.content}
                            </AppText>
                          )}
                        </View>
                      )}
                    </View>
                  ))}
                  {transcriptHintVisible && hasTranscript === false ? (
                    <View style={styles.transcriptRequiredHintBox} accessibilityLiveRegion="polite">
                      <Ionicons name="information-circle" size={22} color={ACCENT_GREEN} />
                      <View style={styles.transcriptRequiredHintTextCol}>
                        <AppText style={styles.transcriptRequiredHintTitle}>
                          {t('askAI.noTranscriptYet')}
                        </AppText>
                        <AppText style={styles.transcriptRequiredHintBody}>
                          {t('askAI.noTranscriptHintBody')}
                        </AppText>
                      </View>
                    </View>
                  ) : null}
                </>
              )}
            </Pressable>
          </BottomSheetScrollView>
        </View>
      </BottomSheet>
      </AskAIFooterContext.Provider>
    </>
  );
});

const styles = StyleSheet.create({
  fixedBarWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: BG_APP,
    paddingTop: 12,
    alignItems: 'center',
  },
  fixedBarInner: {
    width: '80%',
    alignItems: 'center',
  },
  askAiButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 30,
    width: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  askAiButtonDisabled: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  askAiButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  askAiButtonTextDisabled: {
    color: TEXT_SECONDARY,
  },
  disabledHint: {
    fontSize: 12,
    color: TEXT_SECONDARY,
    marginTop: 6,
    textAlign: 'center',
  },
  sheetBackground: {
    backgroundColor: BG_APP,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  handleContainer: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  footerContainer: {
    backgroundColor: BG_APP,
    paddingHorizontal: 16,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: BUBBLE_AI_BG,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#ffffff',
    fontFamily: 'Outfit-Medium',
  },
  headerSubtitle: {
    fontSize: 12,
    color: TEXT_SECONDARY,
    marginTop: 2,
  },
  closeButton: {
    padding: 8,
  },
  chatScroll: {
    flex: 1,
    minHeight: 0,
  },
  chatContent: {
    paddingTop: 16,
    paddingBottom: 12,
  },
  chatContentGrow: {
    flexGrow: 1,
  },
  /** With keyboard open, do not force the list to fill the viewport so scrolling stays meaningful. */
  chatContentKeyboardOpen: {
    flexGrow: 0,
    paddingBottom: 8,
  },
  chatTapDismissArea: {
    flexGrow: 1,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 32,
    gap: 12,
  },
  emptyText: {
    fontSize: 14,
    color: TEXT_SECONDARY,
    textAlign: 'center',
  },
  transcriptRequiredHintBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    maxWidth: '100%',
    borderRadius: 12,
    backgroundColor: 'rgba(13, 148, 136, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(13, 148, 136, 0.35)',
  },
  transcriptRequiredHintTextCol: {
    flex: 1,
    gap: 6,
  },
  transcriptRequiredHintTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: ACCENT_GREEN,
  },
  transcriptRequiredHintBody: {
    fontSize: 14,
    lineHeight: 20,
    color: TEXT_PRIMARY,
  },
  inputFieldWrap: {
    flex: 1,
    position: 'relative',
    minHeight: 44,
  },
  inputBlockedOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2,
    borderRadius: 12,
  },
  messageRow: {
    marginBottom: 16,
  },
  messageRowUser: {
    alignItems: 'flex-end',
  },
  messageRowAi: {
    alignItems: 'flex-start',
  },
  messageLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: ACCENT_GREEN,
    marginBottom: 4,
  },
  messageLabelUser: {
    fontSize: 11,
    fontWeight: '600',
    color: ACCENT_GREEN,
    marginBottom: 4,
  },
  bubble: {
    maxWidth: '90%',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  bubbleUser: {
    backgroundColor: ACCENT_GREEN,
    alignSelf: 'flex-end',
  },
  bubbleAi: {
    backgroundColor: BUBBLE_AI_BG,
    alignSelf: 'flex-start',
    width: '90%',
  },
  bubbleMarkdownWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    alignSelf: 'stretch',
  },
  markdownContent: {
    flex: 1,
    alignSelf: 'stretch',
  },
  bubbleText: {
    fontSize: 15,
    lineHeight: 22,
  },
  bubbleTextUser: {
    color: '#FFFFFF',
  },
  bubbleTextAi: {
    color: TEXT_PRIMARY,
  },
  cursor: {
    width: 2,
    height: 18,
    backgroundColor: ACCENT_GREEN,
    marginLeft: 2,
    opacity: 0.8,
  },
  cursorOnly: {
    width: 2,
    height: 18,
    backgroundColor: ACCENT_GREEN,
    opacity: 0.8,
  },
  bubblePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignSelf: 'flex-end',
  },
  promptsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    gap: 6,
    flexShrink: 0,
  },
  promptsScrollContent: {
    gap: 6,
    paddingRight: 8,
  },
  promptChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  promptChipDisabled: {
    opacity: 0.45,
  },
  promptChipText: {
    fontSize: 13,
    fontWeight: '500',
    color: TEXT_PRIMARY,
    maxWidth: 120,
  },
  promptsArrowHint: {
    paddingLeft: 4,
    opacity: 0.7,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.12)',
    flexShrink: 0,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: TEXT_PRIMARY,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: ACCENT_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: '#374151',
  },
});
